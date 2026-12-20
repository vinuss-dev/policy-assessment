/**
 * Runs inside a worker thread so parsing + bulk DB writes never block the
 * Express event loop. It opens its own Mongo connection (connections can't be
 * shared across threads).
 */
const { parentPort, workerData } = require('worker_threads');
const mongoose = require('mongoose');

const Agent = require('../models/Agent');
const User = require('../models/User');
const UserAccount = require('../models/UserAccount');
const LOB = require('../models/LOB');
const Carrier = require('../models/Carrier');
const Policy = require('../models/Policy');
const { readRows, buildDocuments } = require('../utils/parseFile');

const CHUNK = 500;
const oid = (v) => (v ? new mongoose.Types.ObjectId(v) : null);

// Upsert docs by _id in chunks. $set keeps data fresh, $setOnInsert is not needed
// because ids are deterministic.
async function upsertAll(Model, docs, mapDoc = (d) => d, keyFn = (d) => ({ _id: oid(d._id) })) {
  let upserted = 0, modified = 0;
  for (let i = 0; i < docs.length; i += CHUNK) {
    const ops = docs.slice(i, i + CHUNK).map((d) => {
      const doc = mapDoc(d);
      const { _id, ...rest } = doc;
      return { updateOne: { filter: keyFn(d), update: { $set: rest, ...(_id ? { $setOnInsert: { _id } } : {}) }, upsert: true } };
    });
    const res = await Model.bulkWrite(ops, { ordered: false });
    upserted += res.upsertedCount;
    modified += res.modifiedCount;
  }
  return { upserted, modified, total: docs.length };
}

(async () => {
  const started = Date.now();
  try {
    const { filePath, mongoUri } = workerData;
    await mongoose.connect(mongoUri);

    const docs = buildDocuments(readRows(filePath));
    const withOid = (d) => ({ ...d, _id: oid(d._id) });

    const result = {};
    result.agents = await upsertAll(Agent, docs.agents, withOid);
    result.lobs = await upsertAll(LOB, docs.lobs, withOid);
    result.carriers = await upsertAll(Carrier, docs.carriers, withOid);
    result.users = await upsertAll(User, docs.users, withOid);
    result.accounts = await upsertAll(
      UserAccount,
      docs.accounts,
      (d) => ({ _id: oid(d._id), accountName: d.accountName, userId: oid(d.userId) })
    );
    result.policies = await upsertAll(
      Policy,
      docs.policies,
      (d) => ({
        policyNumber: d.policyNumber,
        policyStartDate: d.policyStartDate,
        policyEndDate: d.policyEndDate,
        policyCategory: oid(d.policyCategory),
        company: oid(d.company),
        userId: oid(d.userId),
        agentId: oid(d.agentId),
      }),
      (d) => ({ policyNumber: d.policyNumber })
    );

    parentPort.postMessage({
      ok: true,
      rowsRead: docs.totalRows,
      rowsSkipped: docs.skipped,
      tookMs: Date.now() - started,
      result,
    });
  } catch (err) {
    parentPort.postMessage({ ok: false, error: err.message });
  } finally {
    await mongoose.disconnect().catch(() => {});
  }
})();
