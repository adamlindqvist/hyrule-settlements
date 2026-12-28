import { Vector3 } from 'three'
import { Batch, type Point, tau } from '../world/geometry.ts'
import { random } from '../world/field.ts'
import { raiderTypes } from './waves.ts'

const liz = raiderTypes.runner.variant, mob = raiderTypes.brute.variant, boss = raiderTypes.chief.variant
const skin = (v: number) => v === liz ? '#318353' : v === mob ? '#362b40' : v === boss ? '#aa4353' : '#f35319'
const bone = '#ffedbd', ink = '#271825', wrap = '#d5be96', moss = '#ada64f', gold = '#ffbf18'
const sides = [-1, 1]

// Tapered sections with circular cross sections perpendicular to the spine.
// Use the same centreline at both levels of detail.
function section(b: Batch, a: Point, end: Point, r: number, tip: number, color: string, n: number) {
  const axis = new Vector3(...end).sub(new Vector3(...a)).normalize()
  const u = new Vector3(1,0,0).cross(axis).normalize()
  const w = axis.clone().cross(u)
  function ring(p: Point, radius: number, i: number): Point {
    const t = tau*i/n
    return new Vector3(...p).addScaledVector(u,radius*Math.cos(t)).addScaledVector(w,radius*Math.sin(t)).toArray()
  }
  for (let i=0; i<n; i++) {
    const x = ring(a,r,i), y = ring(a,r,i+1)
    if (tip) b.quad(x,y,ring(end,tip,i+1),ring(end,tip,i),color)
    else b.tri(x,y,end,color)
  }
}

// Small shapes need only a single ring at distance. Keep the larger
// skulls and torsos round so the silhouette survives the LOD switch.
export class DistantBatch extends Batch {
  override blob(...args: Parameters<Batch['blob']>) {
    const [x,y,z,w,h,d,,color] = args
    if (h > .2) return super.blob(...args)
    const ring: Point[] = [[x-w,y,z],[x,y,z+d],[x+w,y,z],[x,y,z-d]]
    for (let i=0;i<4;i++) {
      const a=ring[i], b=ring[(i+1)%4]
      this.tri(a,b,[x,y+h,z],color)
      this.tri(b,a,[x,y-h,z],color)
    }
  }

  override column(...args: Parameters<Batch['column']>) {
    args[6] = Math.min(args[6], args[3] > .2 ? 5 : 4)
    super.column(...args)
  }
}

function boar(b: Batch, v: number, near: boolean) {
  const king = v === boss, face = skin(v), rand = random(109), n = near ? 10 : 5
  b.blob(0,0,0,king ? .45 : .37,.327,.346,n,face,rand)
  b.blob(0,-.17,.18,.346,.158,.24,n,face,rand)
  b.blob(0,-.165,.366,.289,.089,.065,n,ink,rand)
  b.blob(0,-.011,.388,.183,.118,.123,n,'#ffb0ac',rand)
  for (const s of sides) {
    if (near) {
      // Raised lip, cheek crease and a flared rim around each nostril.
      b.blob(s*.079,-.027,.466,.079,.065,.044,8,'#ea858a',rand)
      b.blob(s*.229,-.087,.317,.113,.044,.061,7,king ? '#853849' : '#c13818',rand)
      section(b,[s*.035,.118,.333],[s*.263,.171,.218],.019,.005,'#7c3028',6)
      if (!king) section(b,[s*.312,.128,.052],[s*.764,.139,-.043],.034,.009,'#b53b22',6)
      else b.column(s*.32,.23,.166,.054,.054,.06,7,gold)
    }
    b.box(s*.068,-.024,.509,.058,.081,.027,ink,s*.42)
    b.box(s*.236,.092,.287,.205,.064,.108,'#651d21',s*.34,s*.4)
    if (near) for (let i=0; i<3; i++) {
      const x = s*(.19-i*.071)
      b.column(x,-.116,.415,.036,0,-.064,5,bone)
      b.column(x,-.227,.409,.032,0,.053,5,bone)
    }
    if (!king) {
      const tip: Point = [s*.891,.163,-.109], base: Point = [s*.29,.13,.04]
      const fold: Point = [s*.612,-.204,.032], root: Point = [s*.304,-.096,.082]
      b.quad(base,tip,fold,root,face)
      b.tri(tip,base,[s*.494,.021,-.177],face)
      b.tri(tip,[s*.494,.021,-.177],fold,'#ae371c')
      b.quad([s*.361,.052,.086],[s*.797,.099,-.037],[s*.587,-.153,.076],[s*.389,-.092,.106],'#ffbd77')
    } else {
      b.column(s*.394,.055,0,.114,0,-.302,5,face,s*.082,.096)
      b.box(s*.316,.044,.248,.055,.157,.046,moss,s*.51)
      section(b,[0,.396,0],[s*.26,.432,0],.065,.044,'#766340',5)
      b.column(s*.26,.432,0,.053,0,.058,5,bone,s*.061)
    }
  }
  if (king) {
    b.column(0,.224,0,.391,.381,.057,n,'#64492f')
    for (let i=0;i<8;i++) {
      const x=Math.sin(tau*i/8), z=Math.cos(tau*i/8)
      b.column(.345*x,.26,.33*z,.075,0,.154,5,bone,.073*x,.073*z)
    }
    b.column(0,.276,0,.077,.055,.324,6,'#665a38')
    b.column(0,.352,0,.104,.083,.086,6,gold)
    b.column(0,.558,0,.061,.116,.129,5,'#9b8651')
    b.column(0,.687,0,.116,0,.149,5,'#ceaf76')
  } else {
    b.column(0,.248,0,.087,.063,.323,6,'#35352c')
    for (let i=0;i<3;i++)
      b.column(0,.338+i*.131,0,.15,i===2 ? 0 : .064,i===2 ? .319 : .109,5,i===2 ? '#a69568' : '#655e42')
  }
}

export function armyHead(v: number, near: boolean, asleep = false) {
  const b = near ? new Batch() : new DistantBatch(), n = near ? 10 : 5, rand = random(42), face = skin(v)
  if (v === liz) {
    b.blob(0,.018,0,.289,.241,.374,n,face,rand)
    section(b,[0,0,.11],[0,-.146,.622],.217,.063,face,n)
    section(b,[0,-.111,.182],[0,-.212,.642],.125,.023,'#b5d369',n)
    for (const s of sides) {
      b.blob(s*.215,.036,.181,.113,.111,.117,n,'#87bb3a',rand)
      if (near) {
        b.blob(s*.061,-.113,.579,.027,.014,.032,6,ink,rand)
        for (let i=0;i<4;i++)
          b.blob(s*.245,.079,-.027-i*.058,.045,.054,.041,6,i%2 ? '#438f5c' : '#649c4c',rand)
      }
      if (near) for (let i=0;i<6;i++)
        b.box(s*(.19-.023*i),-.086-.013*i,.235+.065*i,.039,.037,.057,'#8dc445')
    }
    for (let i=0;i<3;i++) b.column(0,.096,-.288+i*.2,.182,0,.274-i*.035,5,'#526765',0,-.098)
    section(b,[0,.119,.265],[0,.152,.606],.087,.059,'#c7dd96',n)
    section(b,[0,.152,.606],[0,.217,.764],.062,.037,'#d7e9a1',n)
    section(b,[0,.217,.764],[0,.365,.81],.041,0,bone,n)
  } else if (v === mob) {
    b.blob(0,0,0,.254,.23,.268,n,face,rand)
    section(b,[0,.023,.072],[0,.013,.673],.169,.087,face,n)
    b.blob(0,.011,.677,.127,.089,.073,n,'#7cd6ad',rand)
    section(b,[0,-.087,.091],[0,-.23,.529],.115,.052,'#80507e',n)
    b.blob(0,-.174,.42,.072,.054,.157,n,'#e57420',rand)
    for (const s of sides) {
      if (near) {
        for (let i=0;i<4;i++) {
          const z=.287+i*.083
          if (s === 1) section(b,[0,.02,z],[0,.02,z+.019],.148-i*.011,.142-i*.011,'#493951',8)
          b.column(s*.082,-.098,z,.022,0,-.045,5,bone)
        }
        b.tri([s*.207,.074,.026],[s*.388,.127,-.112],[s*.258,-.018,.018],'#805956')
      }
      b.box(s*.044,.008,.742,.039,.065,.028,ink,s*.31)
      b.column(s*.104,-.172,.352,.04,0,.107,5,bone)
      b.box(s*.173,.101,.161,.152,.043,.074,wrap,s*.454,s*.53)
      b.tri([s*.133,.115,0],[s*.445,.149,-.166],[s*.224,-.083,0],wrap)
    }
    section(b,[0,.148,0],[0,.375,.104],.094,.077,'#af935c',n)
    section(b,[0,.375,.104],[0,.467,.329],.078,.047,'#d0b16d',n)
    section(b,[0,.467,.329],[0,.706,.531],.05,0,bone,n)
  } else boar(b,v,near)
  const [x,y,z,iris] = v === liz ? [.269,.051,.244,'#e528b6'] as const
    : v === mob ? [.186,.046,.184,'#ff2274'] as const
    : v === boss ? [.267,-.012,.302,'#ff9212'] as const : [.239,.016,.278,'#00edff'] as const
  const r = v === mob ? .045 : .066
  for (const s of sides) {
    if (asleep) {
      b.box(s*x,y,z+.035,.127,.022,.038,ink,s*.14,s*.46)
      continue
    }
    if (near) b.blob(s*x,y,z,r*1.35,r*1.21,r,n,ink,rand)
    b.blob(s*(x+.021),y,z+.036,r,r,r*.75,n,iris,rand)
    if (near) b.blob(s*(x+.032),y+.008,z+.069,r*.48,r*.48,r*.4,6,bone,rand)
  }
  return b.geometry()
}

export function armyBody(v: number, near: boolean) {
  const b = near ? new Batch() : new DistantBatch(), rand = random(54), n = near ? 11 : 5, face = skin(v)
  const king = v === boss
  if (v === liz) {
    b.column(0,-.074,0,.158,.205,.486,n,face)
    b.blob(0,.202,.111,.142,.294,.122,n,'#c4d06b',rand)
    b.blob(0,.413,-.031,.287,.201,.221,n,'#465b59',rand)
    for (let i=0;i<4;i++) b.column(0,.092+i*.1,-.169,.107,0,.062,5,'#516966',0,-.192)
    if (near) {
      for (let i=0;i<4;i++)
        b.blob(0,.076+i*.063,.207,.12,.038,.036,7,i%2 ? '#bbce66' : '#d6dc81',rand)
      for (const s of sides) {
        b.box(s*.119,.365,.155,.05,.235,.048,'#865633',s*.86,s*.48)
        b.blob(s*.219,.403,0,.127,.123,.17,9,'#667575',rand)
        b.box(s*.223,.415,.164,.043,.043,.035,wrap,.785)
      }
    }
    // Spiral in the sagittal plane, lifted clear of the ground while running.
    let p: Point = [0,.013,-.064], r = .146
    const steps = near ? 20 : 8
    for (let i=0;i<=steps;i++) {
      const t=i/steps, a=t*7.7, radius=.343-.318*t
      const next: Point = [.096*t,.305-radius*Math.cos(a),-.616-radius*Math.sin(a)]
      const end = .106*(1-t)
      section(b,p,next,r,end,i%3 ? face : '#62a55a',near ? 7 : 4)
      p=next
      r=end
    }
  } else if (v === mob) {
    b.column(0,-.065,0,.146,.263,.622,n,face)
    b.blob(0,.519,0,.413,.225,.245,n,face,rand)
    for (const s of sides) {
      if (near) {
        b.blob(s*.245,.514,.112,.175,.149,.124,9,'#453548',rand)
        b.blob(s*.184,.419,-.141,.135,.219,.119,8,face,rand)
        section(b,[s*.208,.559,.239],[s*.33,.523,.226],.025,.012,wrap,6)
      }
      b.box(s*.131,.396,.207,.078,.464,.047,'#8e6243',-s*.45)
      if (near) for (let i=0;i<4;i++) b.box(s*(.069+.037*i),.26+i*.077,.234,.043,.052,.021,'#482b24',.65)
    }
  } else {
    b.blob(0,king ? .125 : .222,0,king ? .534 : .283,king ? .479 : .32,king ? .479 : .216,n,face,rand)
    if (king) {
      b.column(0,.069,0,.53,.537,.052,n,ink)
      for (const s of sides) b.box(s*.315,-.069,.34,.083,.237,.044,moss,-s*.691,s*.56)
    }
    if (near) {
      for (const s of sides) {
        b.blob(s*(king ? .414 : .221),.366,0,king ? .195 : .128,.156,king ? .236 : .14,9,face,rand)
        section(b,[s*(king ? .436 : .168),.401,king ? .231 : .147],
          [s*.021,king ? .209 : .138,king ? .459 : .215],.021,.017,'#513023',6)
        if (king) {
          b.blob(s*.437,.196,-.063,.139,.183,.212,9,'#933d52',rand)
          b.box(s*.381,.109,.349,.049,.063,.071,gold,.5,s*.66)
        } else b.blob(s*.097,.274,.158,.104,.079,.052,8,'#df491b',rand)
      }
      if (king) b.blob(0,-.013,.456,.023,.039,.019,6,ink,rand)
    }
    const count = king ? 4 : 0
    for (let i=-count;i<=count;i++) {
      if (!near && i%3) continue
      const x=i*.101, y=king ? .213+x*x : .137, z=king ? .478-x*x*1.41 : .224
      b.blob(x,y,z,.063,.071,.061,near ? 7 : 4,'#c4b8a1',rand)
      if (near) for (const s of sides) b.box(x+s*.025,y,z+.052,.026,.031,.023,ink)
    }
  }
  if (v !== liz && !king) {
    b.column(0,-.054,0,.225,.209,.099,n,'#6d432e')
    if (near) {
      for (const side of sides) {
        b.box(side*.154,-.004,.151,.059,.084,.045,'#995d35',0,side*.73)
        for (let i=0;i<3;i++)
          b.box(side*(.063-.014*i),-.039-i*.052,.229+i*.009,.046,.017,.024,'#80432c',side*.51)
      }
      b.box(0,.008,.221,.086,.061,.022,'#bf8945')
    }
    b.tri([-.113,.022,.211],[.112,.022,.211],[0,-.254,.258],wrap)
  }
  return b.geometry()
}

export const armLength = (v: number) => v === mob ? .829 : v === boss ? .667 : v === liz ? .507 : .592

export function armyLimb(v: number, arm: boolean, near: boolean) {
  const b = near ? new Batch() : new DistantBatch(), face = skin(v), n = near ? 9 : 5
  const length = arm ? armLength(v) : .39
  const r = v === liz ? .066 : v === boss ? .162 : .107
  b.column(0,-length,0,r*.72,r*1.24,length+.062,n,face)
  b.blob(0,-length,.031,r*1.14,arm ? r : .074,arm ? r : .152,n,face,random(13))
  if (!near) return b.geometry()
  // Shoulder, flexor, folded thumb and individual knuckles.
  const rand = random(132)
  b.blob(0,-length*.158,0,r*1.35,length*.254,r*1.33,9,face,rand)
  b.blob(0,-length*.343,.033,r*1.13,length*.207,r*1.13,8,face,rand)
  if (arm) {
    b.blob(-r*.76,-length+.024,.081,r*.519,r*.692,r*.513,7,face,rand)
    if (v === boss) {
      b.column(0,-length*.903,0,r*1.15,r*1.14,.067,9,ink)
      for (const s of sides) b.column(s*r,-length*.862,0,.041,0,.035,6,bone,s*.107)
    }
  }
  if (v === liz) {
    for (let i=0;i<4;i++)
      b.blob(0,-length*(.45+i*.105),-.051,r*.89,.046,.036,6,i%2 ? '#226a43' : '#519557',rand)
  } else if (arm || v === mob) {
    const start = -length*.831
    b.column(0,start,0,r*.91,r*1.11,length*.404,n,v===mob ? '#97815f' : wrap)
    for (let i=0;i<4;i++)
      b.column(0,start+i*.087*length,0,r*(.948+i*.05),r*(.954+i*.05),.014,n,'#705a43')
  }
  for (const s of [-1,0,1]) {
    b.blob(s*r*.59,-length-(arm ? .053 : .014),arm ? .064 : .119,r*.413,.044,.058,6,face,rand)
    section(b,[s*r*.57,-length,.068],[s*r*.726,-length-(arm ? .136 : .048),arm ? .11 : .23],r*.275,0,bone,5)
  }
  return b.geometry()
}
