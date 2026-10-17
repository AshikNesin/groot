import {execFileSync} from 'node:child_process';
import {writeFileSync} from 'node:fs';
const classes={
 C1:['e9a492e','3f4c82c','d93a676','f191f76','960a9c1'],
 C2:['1367d54','9e5602a'],
 C3:['57b8548','fca6048','6f36cc9'],
 C4:['f9ff64d','6e69daa','2615915','ad66460','ef8890e','afa6e70','da4e6c2'],
 C5:['36c72fe','99e2970','4ba946e','3f4c82c','e23d70e'],
 C6:['d024397','4b8c990'],
 C7:['b6ae389','015cbf2','4ed6b29','3685329','1f71efb','f19a5d0','a651fc4'],
 C8:['c650d93','33d3b67','f204b79','0a14c89','4f1cfb2','92d4705','4cf9cef','9fae663'],
 C9:['f4011a3','03be5dc','399ee35','e95a091'],
 C10:['eb70d0b','f23a88b','2fb3fc2','0cd8077','8346573','6339894'],
 C11:['e97ecc8','8c6fb5d','a7e8d26','b0a391b','18e3200','c097350'],
 C12:['1367d54','4c0a471','b1b9499']
};
const rows=['class\tsha\tsubject\tchanged_paths'];
for(const [name,commits] of Object.entries(classes)){
 console.log(name,commits.length);
 for(const sha of commits){
  execFileSync('git',['merge-base','--is-ancestor',sha,'ecf8399']);
  const full=execFileSync('git',['rev-parse',sha],{encoding:'utf8'}).trim();
  const subject=execFileSync('git',['show','-s','--format=%s',sha],{encoding:'utf8'}).trim();
  const files=execFileSync('git',['diff-tree','--no-commit-id','--name-only','-r',sha],{encoding:'utf8'}).trim().split('\n').join(',');
  rows.push([name,full,subject,files].join('\t'));
 }
}
writeFileSync('local/plan-support/evidence-census.tsv',rows.join('\n')+'\n');
