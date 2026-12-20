const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const themes=require('../lib/themes.ts'),home=require('../lib/home-preferences.ts');
assert.equal(themes.defaultTheme,'daylight');for(const t of themes.themes)assert.equal(themes.resolveTheme(t.id),t.id);
const custom={...home.defaultHome(),sections:[...home.defaultHome().sections].reverse(),hidden:['personal']};assert.deepEqual(home.resolveHome(custom),custom);
const React=require('react');
const {default:Navigation,BrowseLinks}=require('../app/components/scene-navigation.tsx');
const elements=node=>{if(!node||typeof node!=='object')return[];return[node,...React.Children.toArray(node.props?.children).flatMap(elements)];};
const text=n=>typeof n==='string'?n:React.Children.toArray(n?.props?.children).map(text).join('');
let navigated,surface,account=0;
const props={view:'discover',surface:null,submitted:false,gamingEnabled:false,ready:true,savedCount:3,contentRef:{current:null},identity:{name:'Fixture',photo:null,role:'member'},onNavigate:v=>navigated=v,onSurface:v=>surface=v,onAccount:()=>account++};
for(const [label,id] of [['Search','search'],['Library','library'],['Calendar','calendar'],['Home',null]]){
  const mobile=elements(Navigation({...props,surface:id})).find(n=>n.type==='nav'&&n.props['aria-label']==='Mobile navigation');
  const button=elements(mobile).find(b=>b.type==='button'&&text(b)===label);
  assert.equal(button.props['aria-current'],'page');
  button.props.onClick();assert.equal(surface,id);
}
assert.equal(elements(BrowseLinks(props)).some(n=>n.type==='button'&&text(n)==='Gaming'),false);
elements(BrowseLinks({...props,gamingEnabled:true})).find(n=>n.type==='button'&&text(n)==='Gaming').props.onClick();
assert.equal(navigated,'gaming');
elements(Navigation(props)).find(n=>n.props?.['aria-label']==='Your Scene account and settings').props.onClick();
assert.equal(account,1);
assert.equal(elements(Navigation({...props,ready:false})).find(n=>n.props?.['aria-label']==='Your Scene account and settings').props.disabled,true);
console.log('PASS: Daylight defaults, saved preferences, all four destinations, gaming preference and account controls.');
const {renderToStaticMarkup}=require('react-dom/server'),Results=require('../app/components/search-results.tsx').default;
const base={titles:[],people:[],peopleHasMore:false,peopleMessage:'',busy:false,checking:false,selected:['netflix'],offer:'all',feedback:[],isSaved:()=>false,onSave(){},onOpen(){},onFeedback(){},onServices(){},onPerson(){},onMorePeople(){}};
for(const [scope,label] of [['movie','Films'],['series','TV series'],['games','Games']]){const html=renderToStaticMarkup(React.createElement(Results,{...base,mediaScope:scope}));assert.ok(html.includes('>'+label+'</h3>'));if(scope==='games')assert.match(html,/No matching games found/);}
console.log('PASS: scoped film, TV and game result headings and game empty state.');
