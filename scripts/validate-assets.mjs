#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifestPath = path.join(root, 'assets/asset-manifest.json');
const errors = [];
const warnings = [];
const fail = message => errors.push(message);
const warn = message => warnings.push(message);

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

let manifest;
try {
  manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
} catch (error) {
  console.error('[assets] Cannot read manifest:', error.message);
  process.exit(1);
}

if (manifest.schema_version !== 1) fail('schema_version must be 1.');
if (!Array.isArray(manifest.assets)) fail('assets must be an array.');

const ids = new Set();
for (const [index, asset] of (manifest.assets ?? []).entries()) {
  const label = asset?.id || `assets[${index}]`;
  if (!isObject(asset)) { fail(`${label}: asset entry must be an object.`); continue; }
  for (const field of ['id', 'type', 'role', 'path', 'status', 'runtime_usage', 'source', 'verification']) {
    if (asset[field] === undefined || asset[field] === null || asset[field] === '') fail(`${label}: missing required field "${field}".`);
  }
  if (typeof asset.id === 'string') {
    if (ids.has(asset.id)) fail(`Duplicate asset id: ${asset.id}`);
    ids.add(asset.id);
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(asset.id)) fail(`${label}: id must use lowercase kebab-case.`);
  }
  if (!['planned','concept','in-production','implemented-review-required','approved','deprecated'].includes(asset.status)) {
    fail(`${label}: unsupported status "${asset.status}".`);
  }
  if (!['active','catalog-only','planned'].includes(asset.runtime_usage)) {
    fail(`${label}: runtime_usage must be active, catalog-only, or planned.`);
  }
  if (!isObject(asset.source)) fail(`${label}: source must be an object.`);
  else {
    for (const field of ['kind','creator','license']) {
      if (!asset.source[field]) fail(`${label}: source.${field} is required.`);
    }
    if (asset.source.kind === 'licensed-third-party' && !asset.source.source_url) {
      fail(`${label}: third-party asset requires source_url.`);
    }
  }
  if (!isObject(asset.verification)) fail(`${label}: verification must be an object.`);
  else if (asset.status === 'approved') {
    for (const field of ['technical_checks_passed','native_scale_reviewed','in_engine_reviewed','rights_reviewed']) {
      if (asset.verification[field] !== true) fail(`${label}: cannot be approved while verification.${field} is not true.`);
    }
    if (!asset.verification.approved_by) fail(`${label}: approved asset requires approved_by.`);
  }
  if (typeof asset.path !== 'string' || !asset.path) continue;
  if (path.isAbsolute(asset.path) || asset.path.split('/').includes('..')) {
    fail(`${label}: path must be a safe repository-relative path.`);
    continue;
  }
  const absolute = path.resolve(root, asset.path);
  if (!absolute.startsWith(root + path.sep)) { fail(`${label}: path escapes repository root.`); continue; }
  if (!fs.existsSync(absolute)) { fail(`${label}: file not found at ${asset.path}.`); continue; }
  const stat = fs.statSync(absolute);
  if (!stat.isFile()) { fail(`${label}: path is not a file: ${asset.path}.`); continue; }
  const maxBytes = asset.technical?.max_file_bytes;
  if (Number.isFinite(maxBytes) && stat.size > maxBytes) {
    fail(`${label}: ${stat.size} bytes exceeds max_file_bytes ${maxBytes}.`);
  }
  if (asset.technical?.format === 'glb') {
    if (stat.size < 12) { fail(`${label}: GLB is shorter than its 12-byte header.`); continue; }
    const header = Buffer.alloc(12);
    const fd = fs.openSync(absolute, 'r');
    try { fs.readSync(fd, header, 0, 12, 0); } finally { fs.closeSync(fd); }
    const magic = header.toString('ascii', 0, 4);
    const version = header.readUInt32LE(4);
    const declaredLength = header.readUInt32LE(8);
    if (magic !== 'glTF') fail(`${label}: invalid GLB magic header.`);
    if (version !== 2) fail(`${label}: expected glTF binary version 2, got ${version}.`);
    if (declaredLength !== stat.size) fail(`${label}: GLB declared length ${declaredLength} does not match file size ${stat.size}.`);
  }
  if (asset.status !== 'approved') warn(`${label}: status is ${asset.status}; visual/technical approval remains open.`);
  if (asset.runtime_usage === 'catalog-only') warn(`${label}: catalog-only; not confirmed as used by current runtime.`);
}

if (!Array.isArray(manifest.planned_families)) fail('planned_families must be an array.');
console.log(`[assets] Checked ${manifest.assets?.length ?? 0} asset records.`);
for (const warning of warnings) console.warn(`[assets] WARNING: ${warning}`);
for (const error of errors) console.error(`[assets] ERROR: ${error}`);
if (errors.length) {
  console.error(`[assets] FAILED with ${errors.length} error(s) and ${warnings.length} warning(s).`);
  process.exit(1);
}
console.log(`[assets] PASS with ${warnings.length} review warning(s). This is metadata/file validation, not visual QA.`);
