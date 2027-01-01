import type { LevelCollisionData } from './level/LevelDefinition';

export type CollisionShape =
  | { type: 'rect'; width: number; depth: number }
  | { type: 'circle'; radius: number };

export type CollisionBehavior = 'none' | 'solid' | 'slow' | 'damage' | 'restricted' | 'interactive';

export type CollisionProfile = {
  id: string;
  x: number;
  z: number;
  shape: CollisionShape;
  behavior: CollisionBehavior;
  offsetX?: number;
  offsetZ?: number;
  enabled?: boolean;
  speedMultiplier?: number;
  damagePerSecond?: number;
  blocksMovement?: boolean;
  metadata?: Record<string, unknown>;
};

export type CollisionRect = { x: number; z: number; halfWidth: number; halfDepth: number; tag?: string };
export type CollisionEffects = { speedMultiplier: number; damagePerSecond: number; profiles: CollisionProfile[] };

/** X/Z collision and environmental-effect map. Visual meshes are independent from profiles. */
export class CollisionWorld {
  readonly walkable: CollisionRect[] = [];
  readonly solids: CollisionRect[] = [];
  readonly profiles: CollisionProfile[] = [];

  addWalkableRect(x: number, z: number, width: number, depth: number, tag?: string) {
    this.walkable.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2, tag });
  }

  addSolidRect(x: number, z: number, width: number, depth: number, tag?: string) {
    // Legacy rectangle registration remains supported for generated architecture.
    this.solids.push({ x, z, halfWidth: width / 2, halfDepth: depth / 2, tag });
  }

  addProfile(profile: CollisionProfile) {
    if (!profile.id || !Number.isFinite(profile.x) || !Number.isFinite(profile.z)) throw new Error('Collision profiles require an id and finite position.');
    if (profile.shape.type === 'rect') {
      if (![profile.shape.width, profile.shape.depth].every(Number.isFinite) || profile.shape.width <= 0 || profile.shape.depth <= 0) throw new Error(`Invalid rectangle collision dimensions: ${profile.id}`);
    } else if (!Number.isFinite(profile.shape.radius) || profile.shape.radius <= 0) {
      throw new Error(`Invalid circle collision radius: ${profile.id}`);
    }
    this.profiles.push({ enabled: true, ...profile });
  }

  private profileOverlaps(profile: CollisionProfile, x: number, z: number, radius: number) {
    const cx = profile.x + (profile.offsetX ?? 0);
    const cz = profile.z + (profile.offsetZ ?? 0);
    if (profile.shape.type === 'circle') {
      const combined = profile.shape.radius + radius;
      return (x-cx)*(x-cx)+(z-cz)*(z-cz) < combined*combined;
    }
    const dx = Math.max(Math.abs(x-cx)-profile.shape.width/2,0);
    const dz = Math.max(Math.abs(z-cz)-profile.shape.depth/2,0);
    return dx*dx+dz*dz < radius*radius;
  }

  private insideWalkable(x: number, z: number) {
    return this.walkable.some(r => Math.abs(x-r.x) <= r.halfWidth && Math.abs(z-r.z) <= r.halfDepth);
  }

  private overlapsSolid(x: number, z: number, radius: number) {
    const legacy = this.solids.some(r => {
      const dx=Math.max(Math.abs(x-r.x)-r.halfWidth,0);
      const dz=Math.max(Math.abs(z-r.z)-r.halfDepth,0);
      return dx*dx+dz*dz<radius*radius;
    });
    if (legacy) return true;
    return this.profiles.some(profile => profile.enabled !== false &&
      (profile.behavior === 'solid' || profile.behavior === 'restricted' ||
       (profile.behavior === 'interactive' && profile.blocksMovement !== false)) &&
      this.profileOverlaps(profile,x,z,radius));
  }

  /** Environmental effects at a point; damage is reported for the health system to consume. */
  getEffectsAt(x: number, z: number, radius = 0.35): CollisionEffects {
    const profiles=this.profiles.filter(profile=>profile.enabled!==false&&this.profileOverlaps(profile,x,z,radius));
    return {
      speedMultiplier: profiles.filter(p=>p.behavior==='slow').reduce((value,p)=>Math.min(value,p.speedMultiplier??0.5),1),
      damagePerSecond: profiles.filter(p=>p.behavior==='damage').reduce((value,p)=>value+(p.damagePerSecond??0),0),
      profiles
    };
  }

  canOccupy(x: number, z: number, radius = 0.35) {
    const samples=[[0,0],[1,0],[-1,0],[0,1],[0,-1],[0.707,0.707],[0.707,-0.707],[-0.707,0.707],[-0.707,-0.707]];
    return samples.every(([sx,sz])=>{
      const px=x+sx*radius,pz=z+sz*radius;
      return this.insideWalkable(px,pz)&&!this.overlapsSolid(px,pz,radius*0.18);
    })&&!this.overlapsSolid(x,z,radius);
  }

  move(fromX:number,fromZ:number,toX:number,toZ:number,radius=0.35) {
    const dx=toX-fromX,dz=toZ-fromZ,distance=Math.hypot(dx,dz);
    const stepCount=Math.max(1,Math.ceil(distance/Math.max(radius*0.45,0.12)));
    const stepX=dx/stepCount,stepZ=dz/stepCount;
    let x=fromX,z=fromZ;
    for(let i=0;i<stepCount;i++){
      const nextX=x+stepX,nextZ=z+stepZ;
      if(this.canOccupy(nextX,nextZ,radius)){x=nextX;z=nextZ;continue;}
      const xOnly=this.canOccupy(nextX,z,radius),zOnly=this.canOccupy(x,nextZ,radius);
      if(xOnly&&zOnly){if(Math.abs(stepX)>=Math.abs(stepZ))x=nextX;else z=nextZ;}
      else if(xOnly)x=nextX;else if(zOnly)z=nextZ;else break;
    }
    return {x,z};
  }

  /**
   * Find a walkable route through the tile network. Generated floor cells are
   * represented as adjacent walkable rectangles; their centers form a compact
   * navigation graph. Every edge is checked against the same collision rules
   * used by runtime movement, so walls and solid profiles remain authoritative.
   */
  findPath(fromX:number,fromZ:number,toX:number,toZ:number,radius=0.35):Array<{x:number;z:number}>|null {
    const segmentIsClear=(ax:number,az:number,bx:number,bz:number)=>{
      const distance=Math.hypot(bx-ax,bz-az);
      const steps=Math.max(1,Math.ceil(distance/0.5));
      for(let i=1;i<=steps;i++){
        const t=i/steps;
        if(!this.canOccupy(ax+(bx-ax)*t,az+(bz-az)*t,radius))return false;
      }
      return true;
    };

    // Preserve the most direct response for unobstructed clicks.
    if(this.canOccupy(toX,toZ,radius)&&segmentIsClear(fromX,fromZ,toX,toZ)) {
      return [{x:toX,z:toZ}];
    }
    if(!this.walkable.length)return null;

    const stepX=Math.min(...this.walkable.map(rect=>rect.halfWidth*2));
    const stepZ=Math.min(...this.walkable.map(rect=>rect.halfDepth*2));
    if(!Number.isFinite(stepX)||!Number.isFinite(stepZ)||stepX<=0||stepZ<=0)return null;
    const key=(x:number,z:number)=>`${Math.round(x/stepX)},${Math.round(z/stepZ)}`;
    const nodes=new Map<string,{x:number;z:number}>();
    for(const rect of this.walkable){
      const node={x:rect.x,z:rect.z};
      nodes.set(key(node.x,node.z),node);
    }

    const nearestNode=(x:number,z:number,requireClearApproach=false)=>{
      let nearest:{x:number;z:number}|null=null;
      let best=Number.POSITIVE_INFINITY;
      for(const node of nodes.values()){
        const distance=(node.x-x)**2+(node.z-z)**2;
        if(distance>=best||!this.canOccupy(node.x,node.z,radius))continue;
        if(requireClearApproach&&!segmentIsClear(x,z,node.x,node.z))continue;
        best=distance;
        nearest=node;
      }
      return nearest;
    };
    const start=nearestNode(fromX,fromZ,true);
    const goal=nearestNode(toX,toZ);
    if(!start||!goal)return null;
    const startKey=key(start.x,start.z),goalKey=key(goal.x,goal.z);
    const queue=[start];
    const visited=new Set<string>([startKey]);
    const previous=new Map<string,string>();
    const directions=[[stepX,0],[-stepX,0],[0,stepZ],[0,-stepZ]] as const;

    // Breadth-first search is sufficient: all adjacent floor-cell transitions
    // have equal cost, and the generated navigation graph is intentionally small.
    for(let cursor=0;cursor<queue.length&&!visited.has(goalKey);cursor++){
      const current=queue[cursor];
      const currentKey=key(current.x,current.z);
      for(const [dx,dz] of directions){
        const next={x:current.x+dx,z:current.z+dz};
        const nextKey=key(next.x,next.z);
        if(visited.has(nextKey)||!nodes.has(nextKey)||!this.canOccupy(next.x,next.z,radius))continue;
        if(!segmentIsClear(current.x,current.z,next.x,next.z))continue;
        visited.add(nextKey);
        previous.set(nextKey,currentKey);
        queue.push(next);
      }
    }
    if(!visited.has(goalKey))return null;

    const reversed=[goal];
    let cursor=goalKey;
    while(cursor!==startKey){
      const parent=previous.get(cursor);
      if(!parent)return null;
      cursor=parent;
      const node=nodes.get(cursor);
      if(!node)return null;
      reversed.push(node);
    }
    const route=reversed.reverse();
    const waypoints:Array<{x:number;z:number}>=[];
    if(segmentIsClear(fromX,fromZ,route[0].x,route[0].z)) {
      // The first graph node is only needed when the player cannot move
      // directly to the following waypoint.
      if(route.length===1||!segmentIsClear(fromX,fromZ,route[1].x,route[1].z)) {
        waypoints.push(route[0]);
      }
    } else {
      waypoints.push(route[0]);
    }
    for(let i=1;i<route.length;i++){
      const previousPoint=waypoints[waypoints.length-1]??{x:fromX,z:fromZ};
      if(!segmentIsClear(previousPoint.x,previousPoint.z,route[i].x,route[i].z))waypoints.push(route[i-1]);
      waypoints.push(route[i]);
    }
    const last=waypoints[waypoints.length-1]??{x:fromX,z:fromZ};
    if(this.canOccupy(toX,toZ,radius)&&segmentIsClear(last.x,last.z,toX,toZ))waypoints.push({x:toX,z:toZ});
    return waypoints.length?waypoints:[{x:goal.x,z:goal.z}];
  }

  toLevelCollisionData(): LevelCollisionData {
    const serialize=(rectangles:CollisionRect[],prefix:string)=>rectangles.map((rect,index)=>({
      id:`${prefix}-${index}`,x:rect.x,z:rect.z,width:rect.halfWidth*2,depth:rect.halfDepth*2,...(rect.tag?{tag:rect.tag}:{})
    }));
    return {walkable:serialize(this.walkable,'walkable'),solids:serialize(this.solids,'solid')};
  }
}
