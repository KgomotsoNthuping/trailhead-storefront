const fs = require('node:fs');
function median(scores) {
  if (scores.length !== 3 || scores.some(n=>!Number.isInteger(n)||n<0||n>100)) throw Error('Supply exactly three integer scores from 0 to 100');
  return [...scores].sort((a,b)=>a-b)[1];
}
function reportScore(file) {
  const report = JSON.parse(fs.readFileSync(file,'utf8'));
  if (report.configSettings?.formFactor !== 'mobile') throw Error('Report is not mobile');
  const score = report.categories?.performance?.score;
  if (typeof score !== 'number' || !Number.isFinite(score) || score<0 || score>1) throw Error('No valid performance score');
  return Math.round(score*100);
}
if (require.main === module) {
  try {const args=process.argv.slice(2);const scores=args.map(a=>/^\d+$/.test(a)?Number(a):reportScore(a));console.log(`Runs: ${scores.join(', ')} | Median: ${median(scores)}`);}
  catch {console.error('Provide three mobile Lighthouse JSON files or three integer scores (0–100).');process.exitCode=1;}
}
module.exports={median,reportScore};
