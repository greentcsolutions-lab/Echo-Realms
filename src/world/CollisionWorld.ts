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

  toLevelCollisionData(): LevelCollisionData {
    const serialize=(rectangles:CollisionRect[],prefix:string)=>rectangles.map((rect,index)=>({
      id:`${prefix}-${index}`,x:rect.x,z:rect.z,width:rect.halfWidth*2,depth:rect.halfDepth*2,...(rect.tag?{tag:rect.tag}:{})
    }));
    return {walkable:serialize(this.walkable,'walkable'),solids:serialize(this.solids,'solid')};
  }
}
