'use strict';
const fs=require('fs'), path=require('path');
const root=path.resolve(__dirname,'..');
const wxDir=path.join(root,'dist','wechat'),webDir=path.join(root,'dist','web');
fs.mkdirSync(wxDir,{recursive:true});fs.mkdirSync(webDir,{recursive:true});
const shared=['core','scene','sound','icons','workshop','tutorial','tutorial-view','app'];
for(const name of shared)fs.copyFileSync(path.join(root,name+'.js'),path.join(wxDir,name+'.js'));
for(const [source,destination] of [['game.json','game.json'],['wx-entry.js','game.js']]){
  fs.copyFileSync(path.join(root,source),path.join(wxDir,destination));
}
fs.cpSync(path.join(root,'assets'),path.join(wxDir,'assets'),{recursive:true});
const mods=[...shared,'web'].map(name=>{
  const code=fs.readFileSync(path.join(root,name+'.js'),'utf8');
  return JSON.stringify('./'+name)+':function(require,module,exports){\n'+code+'\n}';
});
const bundle='(function(modules){\n"use strict";\nconst cache={};\nfunction require(name){if(cache[name])return cache[name].exports;const mod={exports:{}};cache[name]=mod;modules[name](require,mod,mod.exports);return mod.exports;}\nrequire("./web");\n})({\n'+mods.join(',\n')+'\n});\n';
fs.writeFileSync(path.join(webDir,'counter.js'),bundle);
const shell=fs.readFileSync(path.join(root,'index.html'),'utf8');
fs.writeFileSync(path.join(webDir,'index.html'),shell);
fs.writeFileSync(path.join(root,'dist','点钞机别停.html'),shell.replace('<script src="./counter.js"></script>',()=>'<script>'+bundle.replace(/<\/script/gi,'<\\/script')+'</script>'));
console.log('已生成手机网页和微信小游戏 project.config.json 对应的运行文件。');
