const { Plugin, TFile, Notice } = require("obsidian");
module.exports = class CollectionGraph extends Plugin {
  async onload() {
    this.views=new Map();
    this.catalog=await this.loadData();
    const ws=this.app.workspace;
    for (const evt of ["layout-change","active-leaf-change"]) this.registerEvent(ws.on(evt,()=>this.syncViews()));
    ws.onLayoutReady(()=>this.syncViews());
    this.registerObsidianProtocolHandler("collect-to-vault-graph",async params=>{
      if(params.vault && params.vault!==this.app.vault.getName()) return;
      let leaf=ws.getLeavesOfType("graph")[0];
      if(!leaf){leaf=ws.getLeaf("tab"); await leaf.setViewState({type:"graph",active:true});}
      await ws.revealLeaf(leaf); this.syncViews(); const v=this.views.get(leaf);
      if(v){v.native=false;this.show(v);v.scene?.reset();}
    });
  }
  async onExternalSettingsChange(){
    this.catalog=await this.loadData(); for(const v of this.views.values())this.detach(v);
    this.views.clear();this.syncViews();
  }
  syncViews(){
    const leaves=this.app.workspace.getLeavesOfType("graph");
    for(const [leaf,v] of this.views)if(!leaves.includes(leaf)||leaf.view!==v.owner||!v.panel.isConnected){this.detach(v);this.views.delete(leaf);}
    if(!Array.isArray(this.catalog?.topics))return;
    for(const leaf of leaves){
      if(leaf.isDeferred||this.views.has(leaf))continue;
      const owner=leaf.view, host=owner.contentEl||owner.containerEl.querySelector(".view-content");
      if(!host?.isConnected)continue;
      const panel=host.createDiv({cls:"ctv-galaxy"});
      const v={leaf,host,owner,panel,native:false};
      this.views.set(leaf,v);
      if(owner.addAction)v.toggle=owner.addAction("orbit","切换星系与标准布局",()=>{v.native=!v.native;this.show(v);});
      this.show(v);
    }
  }
  show(v){
    v.host.classList.toggle("ctv-graph-host",!v.native);v.panel.hidden=v.native;
    if(v.native){v.scene?.destroy();v.scene=null;return;}
    if(!v.scene)v.scene=new GalaxyScene(v.panel,this.catalog,(n,e)=>this.openNote(n,v.leaf,e));
  }
  async openNote(n,leaf,event){
    const {vault,metadataCache,workspace}=this.app;
    let f=vault.getAbstractFileByPath(n.file);
    const id=file=>metadataCache.getFileCache(file)?.frontmatter?.source_id;
    if(!(f instanceof TFile)||(id(f)!=null && id(f)!==n.key))f=vault.getMarkdownFiles().find(x=>id(x)===n.key);
    if(!f){new Notice("库中找不到这篇笔记");return;}
    await (event.ctrlKey||event.metaKey?workspace.getLeaf("tab"):leaf).openFile(f,{active:true});
  }
  detach(v){v.scene?.destroy();v.host.classList.remove("ctv-graph-host");v.panel.remove();v.toggle?.remove();}
  onunload(){for(const v of this.views.values())this.detach(v);this.views.clear();}
};
