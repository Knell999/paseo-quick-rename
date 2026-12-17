const assert = require("node:assert/strict");
const ts = require("typescript");
const {create,act} = require("react-test-renderer");
const fs = require("node:fs");
global.IS_REACT_ACT_ENVIRONMENT = true;
const writes = [], routes = [], tabWrites = [];
const tabs = [
  {id:"left",panelId:"paseo/agent",params:{agentId:"a1"},title:"기존 대화"},
  {id:"right",panelId:"paseo/terminal",params:{terminalId:"t1"},title:"기존 터미널"},
  {id:"file",panelId:"paseo/file",params:{agentId:"a1"},title:"file.ts"},
];
const state = {tabs, focusedTabId:"left"};
const workspaceLayout = {get:()=>state};
const ws = { id: "one", ref: {id:"one",hostId:"local"}, title: "기존 이름", name: "folder", projectDisplayName:"sample" };
let failed = false;
const api = {workspaces:{ref(ref) {
  assert.equal(ref,ws.ref);
  return {async setTitle(name) { if(failed) throw Error("offline"); writes.push(name); }};
}}};
function Modal(props){ return props.children; }
Modal.Content="ModalContent";
const mocks = {
  "react-native":{View:"View",Text:"Text",Pressable:"Pressable"},
  "@getpaseo/plugin/client":{
    usePaseo:()=>api,useWorkspace:id=>id===ws.id?ws:null,
    useWorkspaceLayout:()=>workspaceLayout,
    useRpc:contract=>async data=>{
      assert.equal(contract.name,"tab.rename");
      if(failed) throw Error("offline");
      tabWrites.push(contract.input.parse(data));
      return {saved:true};
    }
  },
  "@getpaseo/plugin/client/ui":{Modal, TextInput:"TextInput"},
};
function load(file) {
  const out = ts.transpileModule(fs.readFileSync(file,"utf8"),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,target:ts.ScriptTarget.ES2020}
  }).outputText;
  const result = {};
  new Function("exports","require",out)(result,id=>mocks[id]??require(id));
  return result;
}
mocks["./shared/rename"]=load("shared/rename.ts");
const plugin = load("index.client.tsx");
const registrations = {};
const client = {};
for(const key of ["addScreen","addSidebarFooterItem","addAction","addKeybinding"]) {
  client[key]=x=>{
    const name=key+":"+(x.id??x.action);
    assert.equal(registrations[name],undefined);
    registrations[name]=x;
    return ()=>{delete registrations[name]};
  };
}
const cleanup=plugin.default(client);
const {"addAction:rename":action,"addKeybinding:rename":binding,"addSidebarFooterItem:dialog":host,
  "addScreen:rename":screen,"addAction:rename-tab":tabAction,"addKeybinding:rename-tab":tabBinding}=registrations;
assert.deepEqual(binding,{action:action.id,combo:"Ctrl+Alt+R"});
assert.deepEqual(tabBinding,{action:tabAction.id,combo:"Ctrl+Alt+N"});
assert.equal(tabAction.context,"workspace");
assert.equal(action.context,"workspace");
const props={theme:{colors:{foreground:"#eee",surface0:"#111"}},layout:{compact:false},host:{id:"local"}};
const run=()=>action.run({workspace:ws,openScreen:route=>routes.push(route)});
const runTab=()=>tabAction.run({workspace:ws,workspaceLayout,openScreen:route=>routes.push(route)});
const element=require("react").createElement;
async function checkServer() {
  const calls=[];
  let handler, closed=0, serverId="local";
  mocks["node:fs/promises"]={readFile:async()=>JSON.stringify({listen:"127.0.0.1:6767",serverId:"local"})};
  mocks["@getpaseo/client/node/lean"]={createLeanHostClient:()=>({
    connect:async()=>{}, close:async()=>{closed++}, getLastServerInfoMessage:()=>({serverId}),
    updateAgent:async(id,changes)=>{calls.push([id,changes])},
    renameTerminal:async input=>{calls.push(input);return {success:false}}
  })};
  const stop=load("index.server.ts").default({handle(contract,fn){
    assert.equal(contract.name,"tab.rename");
    handler=data=>fn(contract.input.parse(data),{paseo:{
      agents:{ref:()=>({refresh:async()=>({agent:{id:"a1",workspaceId:ws.id}})})},
      terminals:{list:async()=>({entries:[{id:"t1",workspaceId:ws.id}]})}
    }});
  }});
  assert.deepEqual(await handler({...tabWrites[0],workspaceId:"other"}),{saved:false});
  assert.deepEqual(await handler(tabWrites[0]),{saved:true});
  await assert.rejects(handler(tabWrites[1]),/Terminal rename rejected/);
  serverId="other";
  await assert.rejects(handler(tabWrites[0]),/host changed/);
  assert.equal(closed,3);
  assert.deepEqual(calls,[["a1",{name:"설계 검토"}],{terminalId:"t1",title:"빌드"}]);
  stop();
}
(async()=>{
  let root;
  await act(()=>{root=create(element(host.Component,props));});
  const input=()=>root.root.findByType("TextInput").props;
  const change=value=>act(()=>input().onChangeText(value));
  await act(run);
  assert.equal(input().value,ws.title);
  await change("수정 취소");
  await act(()=>root.root.findByType(Modal).props.onOpenChange(false));
  assert.deepEqual(writes,[]);
  assert.equal(root.toJSON(),null);
  await act(run);
  await change("    ");
  await act(()=>input().onSubmitEditing());
  assert.deepEqual(writes,[]);
  await change("  새 이름  ");
  failed=true;
  await act(()=>input().onSubmitEditing());
  assert.equal(input().value,"  새 이름  ");
  assert.equal(root.root.findByProps({accessibilityRole:"alert"}).type,"Text");
  failed=false;
  await act(()=>input().onSubmitEditing());
  assert.deepEqual(writes,["새 이름"]);
  assert.equal(root.toJSON(),null);
  const cancel=()=>act(()=>root.root.findByType(Modal).props.onOpenChange(false));
  await act(runTab);
  assert.equal(input().value,"기존 대화");
  state.focusedTabId="right";
  await change("  설계 검토  ");
  failed=true;
  await act(()=>input().onSubmitEditing());
  assert.equal(input().value,"  설계 검토  ");
  failed=false;
  await act(()=>input().onSubmitEditing());
  assert.deepEqual(tabWrites,[{workspaceId:ws.id,id:"a1",kind:"agent",title:"설계 검토"}]);
  await act(runTab);
  assert.equal(input().value,"기존 터미널");
  await change("빌드");
  await act(()=>root.root.findAllByType("Pressable")[1].props.onPress());
  assert.deepEqual(tabWrites[1],{workspaceId:ws.id,kind:"terminal",id:"t1",title:"빌드"});
  await act(runTab);
  await change("사라진 탭");
  state.tabs=[];
  await act(()=>input().onSubmitEditing());
  assert.ok(root.root.findByProps({accessibilityRole:"alert"}));
  await cancel();
  state.tabs=tabs;
  for(const id of ["file",null]) {
    state.focusedTabId=id;
    await act(runTab);
    assert.equal(root.root.findAllByType("TextInput").length,0);
    await cancel();
  }
  assert.equal(tabWrites.length,2);
  assert.deepEqual(writes,["새 이름"]);
  await act(()=>root.unmount());
  run();
  assert.deepEqual(routes,[{screenId:screen.id,params:{workspaceId:ws.id}}]);
  let back;
  await act(()=>{root=create(element(screen.Component,{...props,layout:{compact:true},params:routes[0].params,navigation:{openWorkspace:x=>{back=x;}}}));});
  await act(()=>root.root.findAllByType("Pressable")[0].props.onPress());
  assert.deepEqual(back,{workspaceId:ws.id,serverId:"local"});
  await act(()=>root.unmount());
  state.focusedTabId="left";
  runTab();
  assert.deepEqual(routes[1].params,{workspaceId:ws.id,tabId:"left"});
  await act(()=>{root=create(element(screen.Component,{...props,layout:{compact:true},params:routes[1].params}));});
  assert.equal(input().value,"기존 대화");
  await act(()=>root.unmount());
  cleanup();
  assert.deepEqual(registrations,{});
  await checkServer();
  console.log("PASS: shortcuts, workspace, agent, terminal, focus change, closed/unsupported tabs, cancel, blank title, retry, Korean, compact fallback, cleanup");
})().catch(e=>{console.error(e);process.exitCode=1});
