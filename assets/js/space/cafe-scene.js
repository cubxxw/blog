import {createWorkspaceScrollState} from './workspace-scroll-state.mjs';
import {createRendererController} from './rain-room-state.mjs';
import {roomStartupError,importRoomModule} from './room-startup.mjs';

// The private night room and the two terrace rooms share one live workspace.
export function createCafeWorld(options) {
  const source=document.querySelector('[data-space-world-module]');
  const config=JSON.parse(source.textContent);
  // Both CSS3D monitors host these same nodes. Only their outer frames
  // belong to the renderer and disappear on a cross-room passage.
  const scroll=createWorkspaceScrollState();
  const workspaceScroll={
    capture:screen=>scroll.capture(screen.querySelector('[data-space-windows]')),
    restore:screen=>scroll.restore(screen.querySelector('[data-space-windows]'))
  };
  // Opening the door, crossing the water and mounting the new world must
  // all share the successful import, including a recovered module URL.
  const modules=new Map();
  const loadRoom=id=>{
    const url=id==='jiangnan'?config.jiangnan:config.spatial;
    if(!modules.has(url)){
      const pending=importRoomModule(url,source).catch(error=>{
        modules.delete(url);
        throw error;
      });
      modules.set(url,pending);
    }
    return modules.get(url);
  };
  const controller=createRendererController({
    load:async id=>{
      if(source.dataset)source.dataset.requestedRenderer=id;
      let module;try{module=await loadRoom(id);}catch(error){throw roomStartupError('module-load',error);}
      // Recovery imports and browsers without modulepreload events
      // also reach this point, with the actual renderer in hand.
      source.startRoomImages?.();
      options.onBootStage?.('module');return module.createCafeWorld;
    },
    create:(factory,theme)=>{
      let world;try{world=factory({...options,theme,workspaceScroll});}catch(error){throw roomStartupError('scene-build',error);}
      options.onBootStage?.('room');return world;
    },onBusy:value=>options.onTravel?.(value)
  });
  const initial=controller.select(options.theme);
  const firstFrame=initial.then(result=>{if(result.status!=='ready')throw result.error||new Error('Scene unavailable');return true;});
  // Existing focus handoffs read mode immediately after invoking inspect/restore.
  const call=name=>(...args)=>controller.current?controller.current[name]?.(...args):initial.then(()=>controller.current?.[name]?.(...args));
  return {
    prepareTheme:loadRoom,
    firstFrame,start:call('start'),focus:call('focus'),leave:call('leave'),outside:call('outside'),
    inspect:call('inspect'),restoreInspection:call('restoreInspection'),interactCat:call('interactCat'),
    toggleObject:call('toggleObject'),selectRecord:call('selectRecord'),toggleMusic:call('toggleMusic'),
    wake(){controller.current?.wake();},setQuiet(value){controller.setQuiet(value);},
    async setTheme(id){const result=await controller.select(id);if(result.status==='failed')options.onFailure?.(result.error);return result.status==='ready';},
    get mode(){return controller.current?.mode||'intro';},dispose(){controller.dispose();scroll.dispose();}
  };
}
