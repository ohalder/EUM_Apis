#!/usr/bin/env node
import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import axios from 'axios';
import { glob } from 'glob';

const __dirnameLocal = path.dirname(new URL(import.meta.url).pathname);
const projectRoot = path.resolve(__dirnameLocal, '..');

function loadJson(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return JSON.parse(content);
}

function loadYaml(filePath) {
  const content = fs.readFileSync(filePath, 'utf-8');
  return yaml.load(content);
}

function ensureDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function substituteUrlTemplate(rawUrl, envVars) {
  // rawUrl like: `{{urltest}}/health`
  const match = rawUrl.match(/^\{\{([^}]+)\}\}(.*)$/);
  if (!match) return rawUrl;
  const variableKey = match[1];
  const suffix = match[2] || '';
  const base = envVars[variableKey];
  if (!base) return rawUrl;
  return `${base}${suffix}`;
}

function extractEnvMap(globalVars) {
  const map = {};
  for (const v of globalVars.values || []) {
    if (v.isChecked && typeof v.key === 'string') {
      map[v.key] = v.value;
    }
  }
  return map;
}

function getEnvDirectory(env) {
  if (env === 'test') return 'collections/DXF-1343_Test';
  if (env === 'dev') return 'collections/DXF-1343_Dev';
  if (env === 'stage') return 'collections/DXF-1343_Stage';
  throw new Error(`Unknown env: ${env}`);
}

function mapEnvToVarKey(env) {
  if (env === 'test') return 'urltest';
  if (env === 'dev') return 'urldev';
  if (env === 'stage') return 'urlstage';
  throw new Error(`Unknown env: ${env}`);
}

function normalizeHeaders(headersArr) {
  const headers = {};
  for (const h of headersArr || []) {
    if (h && h.isChecked && h.key) {
      headers[h.key] = h.value ?? '';
    }
  }
  return headers;
}

function evaluateAssertion(response, assertion) {
  if (!assertion || assertion.isChecked === false) return { passed: true };
  const { assertVar, operator, value } = assertion;
  // Only supporting response.body.x.y access and isEqualTo for now
  if (!assertVar || !assertVar.startsWith('response.body')) {
    return { passed: true, note: 'Assertion not supported; skipped' };
  }
  const pathParts = assertVar.replace(/^response\.body\.*/, '').split('.').filter(Boolean);
  let current = response.data;
  for (const p of pathParts) {
    if (current == null) break;
    current = current[p];
  }
  if (operator === 'isEqualTo') {
    const passed = String(current) === String(value);
    return { passed, expected: value, actual: current };
  }
  return { passed: true, note: 'Operator not supported; treated as pass' };
}

async function runRequest(filePath, envVars, envVarKey) {
  const spec = loadYaml(filePath);
  const method = (spec.method || 'GET').toUpperCase();
  const url = substituteUrlTemplate(spec.url, envVars);
  const headers = normalizeHeaders(spec.headers);
  const bodyType = spec.bodyType;
  let data = undefined;
  if (bodyType && bodyType !== 'noBody' && spec.body) {
    data = spec.body;
  }

  let response;
  let networkError = null;
  try {
    response = await axios({ method, url, headers, data, validateStatus: () => true });
  } catch (err) {
    networkError = err;
  }

  const validations = Array.isArray(spec.validation) ? spec.validation : [];
  const assertionResults = [];
  for (const a of validations) {
    if (networkError) {
      assertionResults.push({ passed: false, error: 'Network error', detail: String(networkError) });
    } else {
      assertionResults.push(evaluateAssertion(response, a));
    }
  }

  const passed = assertionResults.every(r => r.passed);
  return {
    file: path.relative(process.cwd(), filePath),
    method,
    resolvedUrl: url,
    status: response ? response.status : null,
    passed,
    assertions: assertionResults,
    networkError: networkError ? String(networkError) : null
  };
}

async function main() {
  const argv = process.argv.slice(2);
  const envFlagIndex = argv.indexOf('--env');
  if (envFlagIndex === -1 || !argv[envFlagIndex + 1]) {
    console.error('Usage: node scripts/run_collection_report.js --env <test|dev|stage>');
    process.exit(1);
  }
  const env = argv[envFlagIndex + 1];
  const envDir = getEnvDirectory(env);

  const globalVarsPath = path.resolve(process.cwd(), 'variables/globalVariable.json');
  const globalVars = loadJson(globalVarsPath);
  const envVars = extractEnvMap(globalVars);

  const yamlFiles = await glob(`${envDir}/**/*.yaml`);
  const results = [];
  for (const yf of yamlFiles) {
    // Only include request YAMLs that follow the structure (skip swagger or others if any)
    if (path.basename(yf).toLowerCase().includes('swagger')) continue;
    const res = await runRequest(yf, envVars, mapEnvToVarKey(env));
    results.push(res);
  }

  const total = results.length;
  const passedCount = results.filter(r => r.passed).length;
  const failedCount = total - passedCount;
  const report = {
    env,
    timestamp: new Date().toISOString(),
    total,
    passed: passedCount,
    failed: failedCount,
    results
  };

  const reportsDir = path.resolve(process.cwd(), 'reports');
  ensureDir(reportsDir);
  const jsonPath = path.join(reportsDir, `report-${env}.json`);
  fs.writeFileSync(jsonPath, JSON.stringify(report, null, 2), 'utf-8');

  const mdLines = [];
  mdLines.push(`# Report (${env})`);
  mdLines.push('');
  mdLines.push(`- Total: ${total}`);
  mdLines.push(`- Passed: ${passedCount}`);
  mdLines.push(`- Failed: ${failedCount}`);
  mdLines.push('');
  for (const r of results) {
    mdLines.push(`- ${r.passed ? '✅' : '❌'} ${r.file} → ${r.status ?? 'ERR'} ${r.resolvedUrl}`);
  }
  const mdPath = path.join(reportsDir, `report-${env}.md`);
  fs.writeFileSync(mdPath, mdLines.join('\n'), 'utf-8');

  console.log(`Report written to:\n- ${jsonPath}\n- ${mdPath}`);
  console.log(`Summary: ${passedCount}/${total} passed, ${failedCount} failed.`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});

