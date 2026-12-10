const {execFileSync} = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const patterns = [/\b(?:shpat|shpca|shpss|shppa|shpua|shpvt|shptka)_[a-f0-9]{20,}\b/i, /-----BEGIN (?:RSA |EC |OPENSSH |DSA )?PRIVATE KEY-----/, /\bgh[pousr]_[A-Za-z0-9]{30,}\b/, /\bgithub_pat_[A-Za-z0-9_]{30,}\b/];
const envName = /(?:^|\/)[.]env(?:$|[.](?!example$)[^/]+$)/;
function git(repo,args,encoding='utf8'){return execFileSync('git',['-C',repo,...args],{encoding,maxBuffer:128*1024*1024,stdio:['ignore','pipe','pipe']});}
function configuredSecrets(root){
  const keys=['PRIVATE_STOREFRONT_API_TOKEN','SHOPIFY_API_SECRET','SESSION_SECRET','SHOPIFY_ACCESS_TOKEN'];
  const values=keys.map(key=>process.env[key]);
  for(const file of ['.env','.env.local','.env.development','.env.development.local','.env.production','.env.production.local']){
    const target=path.join(root,file);if(!fs.existsSync(target))continue;
    for(const line of fs.readFileSync(target,'utf8').split(/\r?\n/)){
      const match=line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(.*)$/);if(!match||!keys.includes(match[1]))continue;
      let value=match[2].trim();if(/^['"]/.test(value)){const quote=value[0];const end=value.indexOf(quote,1);if(end>0)value=value.slice(1,end);}else value=value.replace(/\s+#.*$/,'');values.push(value);
    }
  }
  return [...new Set(values.filter(v=>typeof v==='string'&&v.length>=12&&!/^(?:example|placeholder|replace|your[_-]|change[_-]|test[_-]|dummy)/i.test(v)))];
}
function audit(repo, extraSecrets=[]){
  const root=git(repo,['rev-parse','--show-toplevel']).trim();
  const secrets=[...new Set([...extraSecrets,...configuredSecrets(root)])];
  const names=git(root,['log','--all','--format=','--name-only','-z']).split('\0').map(x=>x.replace(/^\n+/,''));
  const tracked=git(root,['ls-files','-z']).split('\0');
  const envHits=new Set([...names,...tracked].filter(name=>envName.test(name)));
  const objects=git(root,['rev-list','--objects','--all']).split(/\r?\n/).filter(Boolean);
  const ids=[...new Set(objects.map(line=>line.split(' ')[0]))];
  let blobs=0, historicalMatches=0, stagedMatches=0;
  const suspicious=content=>patterns.some(pattern=>pattern.test(content))||secrets.some(secret=>content.includes(secret));
  for(const id of ids){if(git(root,['cat-file','-t',id]).trim()!=='blob')continue;blobs++;if(suspicious(git(root,['cat-file','blob',id])))historicalMatches++;}
  for(const name of tracked.filter(Boolean)){let content;try{content=git(root,['show',`:${name}`]);}catch{continue;}if(suspicious(content))stagedMatches++;}
  return {blobs,envFiles:envHits.size,historicalMatches,stagedMatches,knownSecrets:secrets.length};
}
if(require.main===module){
  try{const repos=process.argv.slice(2);if(!repos.length)repos.push('.');const sharedSecrets=repos.flatMap(repo=>configuredSecrets(git(repo,['rev-parse','--show-toplevel']).trim()));let failed=false;for(const repo of repos){const result=audit(repo,sharedSecrets);const bad=result.envFiles||result.historicalMatches||result.stagedMatches;failed ||= Boolean(bad);console.log(`${bad?'FAIL':'PASS (limited scan)'} ${path.basename(path.resolve(repo))}: ${result.blobs} history blobs, ${result.envFiles} tracked/historical env paths, ${result.historicalMatches} suspicious history blobs, ${result.stagedMatches} suspicious index files; ${result.knownSecrets} configured values checked.`);}if(failed)process.exitCode=1;}
  catch{console.error('FAIL: Repository audit could not complete. No secret values printed.');process.exitCode=1;}
}
module.exports={audit};
