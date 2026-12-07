export function createMachineDrawer({THREE, X, Z, scene, storeData, mesh, color, wood, worktopWood, doorGreen}) {
  // Equipment fits the reference footprint, with the operator side facing the aisle.
  function drawCatalogMachine(f, detail) {
    const vacuum = f.kind === 'vacuum';
    const group = new THREE.Group();
    group.position.set(X(f.x+f.w/2),0,Z(f.y+f.d/2));
    group.rotation.y = f.yaw ?? (vacuum ? Math.PI/2 : -Math.PI/2);
    scene.add(group);

    const width = f.d/storeData.scale.y;
    const depth = f.w/storeData.scale.x;
    const base = vacuum ? (f.counterHeight ?? .84) : (f.workingHeight ?? .70);
    const machineHeight = f.height-base;
    const steel = '#b7c2c5';
    const dark = '#263439';
    const cube = (w,h,d,x,y,z,shade,opacity=1) => {
      const part = mesh(new THREE.BoxGeometry(w,h,d),color(shade,opacity),group,detail);
      part.position.set(x,y,z);
      return part;
    };
    const cylinder = (radius,height,x,y,z,shade) => {
      const part = mesh(new THREE.CylinderGeometry(radius,radius,height,24),color(shade),group,detail);
      part.position.set(x,y,z);
      return part;
    };
    if (vacuum) {
      cube(width*.94,base-.065,depth*.92,0,(base-.065)/2,0,wood);
      cube(width*.94,.065,depth*.94,0,base-.0325,0,worktopWood);
      cube(width*.83,base-.15,.018,0,(base-.15)/2+.055,depth*.46,doorGreen);
      cube(.085,.012,.023,0,base-.17,depth*.49,steel);
      cube(width*.83,machineHeight*.64,depth*.82,0,base+machineHeight*.32,0,steel);
      cube(width*.76,.024,depth*.70,0,base+machineHeight*.65,0,dark);
      const lid = mesh(new THREE.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2),
        color('#83a4a8',.48),group,detail);
      lid.scale.set(width*.36,machineHeight*.35,depth*.33);
      lid.position.set(0,base+machineHeight*.65,0);
      cube(width*.55,.067,.012,0,base+.075,depth*.42,dark);
      cube(.073,.028,.005,-width*.12,base+.081,depth*.44,'#99d3b2');
      for (const x of [0,.027,.054]) cube(.012,.013,.006,x+.027,base+.077,depth*.44,'#d7dedb');
      cube(width*.33,.018,.035,0,base+machineHeight*.68,depth*.31,steel);
      return;
    }

    cube(width*.88,.045,depth*.92,0,.0225,0,dark);
    const columnHeight = base+machineHeight*.79-.045;
    cube(width*.47,columnHeight,depth*.24,0,.045+columnHeight/2,-depth*.30,steel);
    cube(width*.84,.045,depth*.88,0,base+.0225,0,steel);
    cube(width*.73,machineHeight*.21,depth*.62,0,f.height-machineHeight*.105,-depth*.12,dark);
    cube(.071,.030,.006,-width*.11,f.height-machineHeight*.10,depth*.193,'#9cd6be');
    cube(.023,.023,.007,width*.17,f.height-machineHeight*.10,depth*.193,'#c44c40');
    cylinder(width*.15,.032,0,f.height-machineHeight*.21-.016,depth*.11,steel);
    cylinder(width*.20,.025,0,base+.0575,depth*.11,dark);
    cylinder(width*.15,.034,0,base+.087,depth*.11,steel);
  }
  return drawCatalogMachine;
}
