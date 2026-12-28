// Keep provenance outside the served tree. The two builds used for cold
// comparisons must come from clean worktrees and distinct, immutable outputs.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';

function digest(root) {
  const hash = createHash('sha256');
  const files = fs.readdirSync(root, {recursive:true, withFileTypes:true})
    .filter(entry=>entry.isFile()).map(entry=>path.join(entry.parentPath,entry.name)).sort();
  for(const file of files) {
    hash.update(path.relative(root,file)).update('\0');
    hash.update(createHash('sha256').update(fs.readFileSync(file)).digest());
  }
  return hash.digest('hex');
}

export function verifyBuild(root, expectedSHA) {
  const real = fs.realpathSync(root);
  const stamp = JSON.parse(fs.readFileSync(real+'.audit.json','utf8'));
  if(stamp.sha!==expectedSHA || stamp.digest!==digest(real))
    throw new Error('Build does not match the recorded source and output: '+real);
  return stamp;
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const git = (...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
  const root = path.resolve(process.env.SITE_OUTPUT_DIR);
  const sha = git('rev-parse','HEAD');
  const clean = ()=>!git('status','--porcelain') && git('rev-parse','HEAD')===sha;
  if(fs.existsSync(root) || !clean()) throw new Error('Expected a new output directory and clean checkout');
  const base = 'http://127.0.0.1:'+(process.env.SITE_PORT || 15181)+'/';
  const hugo = execFileSync('hugo',['version'],{encoding:'utf8'}).trim();
  execFileSync('hugo',['--minify','--environment','production','--baseURL',base,'--destination',root],{stdio:'inherit'});
  if(!clean()) throw new Error('Checkout changed during the build');
  fs.writeFileSync(fs.realpathSync(root)+'.audit.json',
    JSON.stringify({sha,hugo,base,digest:digest(root)},null,2)+'\n',{flag:'wx'});
}
