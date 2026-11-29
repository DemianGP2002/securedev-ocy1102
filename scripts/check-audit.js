const fs = require('node:fs');
const report = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const counts = report.metadata?.vulnerabilities;

if (report.error || !counts || !['critical', 'high', 'moderate', 'low', 'info', 'total']
  .every(key => Number.isInteger(counts[key]) && counts[key] >= 0)) {
  console.error('npm audit no entregó un resultado válido.');
  process.exitCode = 1;
} else {
  console.log(JSON.stringify(counts));
  if (counts.high > 0 || counts.critical > 0) {
    process.exitCode = 1;
  }
}
