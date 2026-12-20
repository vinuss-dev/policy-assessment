const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { parse } = require('csv-parse/sync');
const XLSX = require('xlsx');

const str = (v) => (v === undefined || v === null ? '' : String(v).trim());
const orNull = (v) => (str(v) === '' ? null : str(v));

function toDate(v) {
  if (v instanceof Date) return isNaN(v) ? null : v;
  if (typeof v === 'number') {
    // Excel serial date
    const d = XLSX.SSF.parse_date_code(v);
    return d ? new Date(Date.UTC(d.y, d.m - 1, d.d)) : null;
  }
  const s = str(v);
  if (!s) return null;
  const d = new Date(s);
  return isNaN(d) ? null : d;
}

// Deterministic ObjectId-compatible id => re-uploading the same file is idempotent
// and we never need a lookup round-trip to link collections.
function idFor(type, key) {
  return crypto.createHash('md5').update(`${type}:${key.toLowerCase()}`).digest('hex').slice(0, 24);
}

function readRows(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.csv') {
    return parse(fs.readFileSync(filePath), {
      columns: (h) => h.map((c) => c.trim()),
      skip_empty_lines: true,
      bom: true,
      relax_column_count: true,
    });
  }
  const wb = XLSX.readFile(filePath, { cellDates: true });
  return XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '', raw: true });
}

/**
 * Turn raw sheet rows into per-collection documents (de-duplicated).
 */
function buildDocuments(rows) {
  const agents = new Map(), lobs = new Map(), carriers = new Map();
  const users = new Map(), accounts = new Map(), policies = new Map();
  let skipped = 0;

  for (const r of rows) {
    const policyNumber = str(r.policy_number);
    const firstName = str(r.firstname);
    if (!policyNumber || !firstName) { skipped++; continue; }

    const agentName = str(r.agent), categoryName = str(r.category_name), companyName = str(r.company_name);
    const email = str(r.email).toLowerCase(), dob = str(r.dob);

    const agentId = agentName ? idFor('agent', agentName) : null;
    const lobId = categoryName ? idFor('lob', categoryName) : null;
    const carrierId = companyName ? idFor('carrier', companyName) : null;
    const userId = idFor('user', `${firstName}|${email}|${dob}`);

    if (agentId) agents.set(agentId, { _id: agentId, agentName });
    if (lobId) lobs.set(lobId, { _id: lobId, categoryName });
    if (carrierId) carriers.set(carrierId, { _id: carrierId, companyName });

    users.set(userId, {
      _id: userId,
      firstName,
      dob: toDate(r.dob),
      address: orNull(r.address),
      phone: orNull(r.phone),
      state: orNull(r.state),
      zip: orNull(r.zip),
      email: orNull(email),
      gender: orNull(r.gender),
      userType: orNull(r.userType),
    });

    const accountName = str(r.account_name);
    if (accountName) {
      const accId = idFor('account', `${accountName}|${userId}`);
      accounts.set(accId, { _id: accId, accountName, userId });
    }

    policies.set(policyNumber, {
      policyNumber,
      policyStartDate: toDate(r.policy_start_date),
      policyEndDate: toDate(r.policy_end_date),
      policyCategory: lobId,
      company: carrierId,
      userId,
      agentId,
    });
  }

  return {
    agents: [...agents.values()],
    lobs: [...lobs.values()],
    carriers: [...carriers.values()],
    users: [...users.values()],
    accounts: [...accounts.values()],
    policies: [...policies.values()],
    skipped,
    totalRows: rows.length,
  };
}

module.exports = { readRows, buildDocuments };
