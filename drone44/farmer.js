/* The student keeps their own character, clothes and hair on the farm: no
   farmer hat, work outfit or hair trim. The module stays so the loading
   screen and farm scene can still check that it is ready. */
window.FarmPeople55=(()=>{
 let ready=false,active=false;
 function update(){if(ready&&characterState.player)active=!!window.FarmScene63?.active;}
 function draw(){}
 function init(){ready=true;update();}
 return {init,update,draw,snapshot:()=>({ready,error:null,active,model:characterState.player?.model.id,originalAvatar:true}),test:{get farmer(){return characterState.player;},get student(){return characterState.player;}}};
})();
{
 const update=RobotExhibit20.update,tele=teleport;
 RobotExhibit20.update=function(dt){FarmPeople55.update();update(dt);FarmPeople55.update();};
 teleport=function(...args){const result=tele(...args);FarmPeople55.update();return result;};
 const start=()=>{if(!state.ready||!characterState.player||typeof FarmBoundary48==='undefined'||!FarmBoundary48.snapshot().ready){setTimeout(start,250);return;}FarmPeople55.init();};start();
}
