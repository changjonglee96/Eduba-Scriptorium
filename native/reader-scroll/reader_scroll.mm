// Application-local NSEvent monitoring only. No global hook or Accessibility permission.
#import <Cocoa/Cocoa.h>
#include <node_api.h>
#include <cstring>
struct Packet { double x,y,dx,dy; uint32_t phase,momentum,modifiers; };
struct Monitor { id token=nil; napi_threadsafe_function callback=nullptr; };
static void deliver(napi_env env,napi_value callback,void*,void* raw){
  Packet* p=static_cast<Packet*>(raw);
  if(env&&callback){
    napi_value object,value,global,result;napi_create_object(env,&object);
    const char* names[]={"x","y","dx","dy","phase","momentum","modifiers"};
    double values[]={p->x,p->y,p->dx,p->dy,double(p->phase),double(p->momentum),double(p->modifiers)};
    for(int i=0;i<7;i++){napi_create_double(env,values[i],&value);napi_set_named_property(env,object,names[i],value);}
    napi_get_global(env,&global);napi_call_function(env,global,callback,1,&object,&result);
  }
  delete p;
}
static void stopMonitor(Monitor* m){
  if(m->token){[NSEvent removeMonitor:m->token];m->token=nil;}
  if(m->callback){napi_release_threadsafe_function(m->callback,napi_tsfn_abort);m->callback=nullptr;}
}
static void cleanup(void* raw){stopMonitor(static_cast<Monitor*>(raw));}
static void finalize(napi_env env,void* raw,void*){
  Monitor* m=static_cast<Monitor*>(raw);napi_remove_env_cleanup_hook(env,cleanup,m);stopMonitor(m);delete m;
}
static napi_value start(napi_env env,napi_callback_info info){
  size_t argc=2;napi_value args[2];napi_get_cb_info(env,info,&argc,args,nullptr,nullptr);
  bool buffer=false;napi_valuetype type=napi_undefined;
  if(argc==2){napi_is_buffer(env,args[0],&buffer);napi_typeof(env,args[1],&type);}
  if(!buffer||type!=napi_function){napi_throw_type_error(env,nullptr,"Expected native NSView handle and callback");return nullptr;}
  void* bytes=nullptr;size_t size=0;napi_get_buffer_info(env,args[0],&bytes,&size);
  if(size<sizeof(uintptr_t)){napi_throw_type_error(env,nullptr,"Invalid native view handle");return nullptr;}
  uintptr_t pointer=0;std::memcpy(&pointer,bytes,sizeof(pointer));
  NSView* view=(__bridge NSView*)(void*)pointer;NSWindow* owner=view.window;
  if(!owner){napi_throw_error(env,nullptr,"Native view has no window");return nullptr;}
  Monitor* m=new Monitor();napi_value name;napi_create_string_utf8(env,"ReaderScrollPhase",NAPI_AUTO_LENGTH,&name);
  if(napi_create_threadsafe_function(env,args[1],nullptr,name,512,1,nullptr,nullptr,nullptr,deliver,&m->callback)!=napi_ok){delete m;napi_throw_error(env,nullptr,"Cannot create scroll callback");return nullptr;}
  napi_unref_threadsafe_function(env,m->callback);
  m->token=[NSEvent addLocalMonitorForEventsMatchingMask:NSEventMaskScrollWheel handler:^NSEvent*(NSEvent* event){
    if(event.window!=owner)return event;
    const NSUInteger phase=event.phase,momentum=event.momentumPhase;
    // Pure vertical movement stays on Chromium's normal fast path; lifecycle events
    // are always forwarded, even when they carry no horizontal delta.
    if(event.scrollingDeltaX==0&&!(phase&(NSEventPhaseBegan|NSEventPhaseEnded|NSEventPhaseCancelled|NSEventPhaseMayBegin))&&momentum==NSEventPhaseNone)return event;
    NSView* content=owner.contentView;NSPoint point=[content convertPoint:event.locationInWindow fromView:nil];
    Packet* p=new Packet{point.x,content.isFlipped?point.y:content.bounds.size.height-point.y,-event.scrollingDeltaX,-event.scrollingDeltaY,uint32_t(phase),uint32_t(momentum),uint32_t(event.modifierFlags)};
    if(napi_call_threadsafe_function(m->callback,p,napi_tsfn_nonblocking)!=napi_ok)delete p;
    return event; // Never consume native vertical scrolling or alter normal controls.
  }];
  napi_add_env_cleanup_hook(env,cleanup,m);napi_value external;napi_create_external(env,m,finalize,nullptr,&external);return external;
}
static napi_value stop(napi_env env,napi_callback_info info){
  size_t argc=1;napi_value value;napi_get_cb_info(env,info,&argc,&value,nullptr,nullptr);Monitor* m=nullptr;
  if(argc&&napi_get_value_external(env,value,reinterpret_cast<void**>(&m))==napi_ok&&m)stopMonitor(m);
  napi_get_undefined(env,&value);return value;
}
static napi_value init(napi_env env,napi_value exports){
  napi_value fn;napi_create_function(env,"start",NAPI_AUTO_LENGTH,start,nullptr,&fn);napi_set_named_property(env,exports,"start",fn);
  napi_create_function(env,"stop",NAPI_AUTO_LENGTH,stop,nullptr,&fn);napi_set_named_property(env,exports,"stop",fn);return exports;
}
NAPI_MODULE(NODE_GYP_MODULE_NAME,init)
