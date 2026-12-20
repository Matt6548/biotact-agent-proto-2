"""Rebuild the two transparent wax plates with Blender 4.3.2.
blender -b -t 3 --python wax.py -- 960 192
blender -b -t 3 --python wax.py -- 960 192 blend
Every shape, surface and light is procedural. No external assets required.
Coordinates in the 480x480 design space are measured from the top left.
Use the centre of the carbon tip (238,211) for the base of the live flame.
The wax pool is at (240,235). The candle remains motionless in both states.
"""
import bpy, os, sys
from math import sin,cos,pi,tau,hypot,exp,sqrt
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
args=sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
resolution=int(args[0]) if args else 960
samples=int(args[1]) if len(args)>1 else 192
modes=args[2:] if len(args)>2 else ["lit","dark"]
root=os.path.dirname(os.path.abspath(__file__))
bpy.ops.wm.read_factory_settings(use_empty=True)
s=bpy.context.scene
s.render.engine="CYCLES";s.cycles.device="CPU";s.cycles.samples=samples
s.cycles.use_denoising=False;s.cycles.max_bounces=5;s.cycles.diffuse_bounces=2;s.cycles.glossy_bounces=3
s.render.film_transparent=True
s.render.dither_intensity=0
s.render.use_border=True;s.render.border_min_x=.23;s.render.border_max_x=.77;s.render.border_min_y=.08;s.render.border_max_y=.58;s.render.use_crop_to_border=False
s.cycles.sample_clamp_indirect=2.0;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.015
s.render.resolution_x=s.render.resolution_y=resolution;s.render.resolution_percentage=100
s.render.threads_mode='FIXED';s.render.threads=3
s.render.image_settings.file_format="PNG";s.render.image_settings.color_mode="RGBA"
s.render.image_settings.compression=75
s.view_settings.view_transform="AgX";s.view_settings.look='AgX - Medium High Contrast'
s.world=bpy.data.worlds.new("Blue hour")
s.world.use_nodes=True
s.world.node_tree.nodes['Background'].inputs[0].default_value=(.037,.049,.084,1)
C=sqrt(.96)
def xyz(x,y,v):return Vector((x*.01,y*.01,(240-v)*.01/C))
def polar(r,v,a):return xyz(r*cos(a),r*sin(a),v)
def obj(data):
    o=bpy.data.objects.new(data.name,data);s.collection.objects.link(o);return o
cam=obj(bpy.data.cameras.new("Registered orthographic projection"))
cam.data.type='ORTHO';cam.data.ortho_scale=4.8;cam.location=(0,-12*C,2.4)
cam.rotation_euler=(-cam.location).to_track_quat('-Z','Y').to_euler();s.camera=cam
def mat(name,rgb,rough,metal=0,bump=0):
    m=bpy.data.materials.new(name);m.use_nodes=True
    nodes=m.node_tree.nodes;link=m.node_tree.links.new
    p=nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*rgb,1)
    p.inputs['Roughness'].default_value=rough
    p.inputs['Metallic'].default_value=metal
    if bump:
        tc=nodes.new("ShaderNodeTexCoord");tc.location=(-1020,80)
        no=nodes.new("ShaderNodeTexNoise");no.location=(-815,80)
        no.inputs['Scale'].default_value=95 if metal else 60
        no.inputs['Detail'].default_value=2.2;no.inputs['Roughness'].default_value=.78
        link(tc.outputs['Object'],no.inputs['Vector'])
        n=nodes.new("ShaderNodeBump");n.location=(-405,-20)
        n.inputs["Strength"].default_value=bump;n.inputs["Distance"].default_value=.006
        link(no.outputs["Fac"],n.inputs["Height"]);link(n.outputs["Normal"],p.inputs["Normal"])
    return m
metal=mat('Hand-turned bronze',(.47,.231,.08),.263,.92,.23)
polish=mat('Burnished edges',(.63,.337,.115),.178,.93,.085)
inset=mat('Dark oxidised recess',(.067,.032,.019),.42,.84,.38)
wax=mat('Warm beeswax',(.92,.683,.4),.3,0,.11)
p=wax.node_tree.nodes['Principled BSDF']
p.inputs['IOR'].default_value=1.445
p.inputs['Subsurface Weight'].default_value=.33
p.inputs['Subsurface Radius'].default_value=(1,.55,.255)
p.inputs['Subsurface Scale'].default_value=.095
p.subsurface_method='BURLEY'
# Internal amber scattering is a low-frequency approximation, turned off for the moonlit plate.
att=wax.node_tree.nodes.new('ShaderNodeAttribute');att.attribute_name='WaxLight';att.location=(-530,-360)
wax.node_tree.links.new(att.outputs['Color'],p.inputs['Emission Color'])
lake=mat('Melted wax',(.59,.31,.12),.126)
lake.node_tree.nodes['Principled BSDF'].inputs['Coat Weight'].default_value=.28
charcoal=mat('Charred cotton',(.018,.007,.002),.73,0,.85)
fibre=mat('Scorched fibre',(.073,.027,.008),.61)
ash=mat('Ash',(.135,.08,.056),.86)
def surface(name,rings,materials,n,smooth=True,warm=False):
    verts=[];quads=[];indices=[];tints=[]
    for j,(sample,mi) in enumerate(rings):
        for k in range(n):
            a=tau*k/n
            r,v=sample(a)
            verts.append(polar(r,v,a))
            if warm:
                distance=hypot(max(0,v-225),r*.51)
                g=exp(-distance/42)*max(0,min(1,(385-v)/90))
                tints.append((1.89*g,.504*g**1.47,.048*g*g,1))
            if j:
                i=(j-1)*n+k;q=(j-1)*n+(k+1)%n
                quads.append((i,q,q+n,i+n))
                indices.append(mi)
    mesh=bpy.data.meshes.new(name);mesh.from_pydata(verts,[],quads);mesh.update()
    for m in materials:mesh.materials.append(m)
    if warm:
        attr=mesh.color_attributes.new(name="WaxLight",type='FLOAT_COLOR',domain='POINT')
        attr.data.foreach_set("color",[x for c in tints for x in c])
    for f,mi in zip(mesh.polygons,indices):f.use_smooth=smooth;f.material_index=mi
    return obj(mesh)
def lathe(name,profile,materials,detail=240):
    def fix(r,v):return lambda a:(r,v)
    return surface(name,[(fix(r,v),mi) for r,v,mi in profile],materials,detail)
dish=[(.01,415,0),(82,415,0),(85,414.9,0),(86.5,414.3,1),(87.5,413,1),(88,412,1),
    (87.4,411,0),(86.4,410.4,0),(86.4,408.5,2),(89,408.4,0),(93,408,1),
    (103,406,0),(112,403,0),(117,400.5,0),(119,399,0),(119.4,398.4,1),(119.45,397.5,1),
    (119.3,397,2),(120,396.6,2),(121.5,396,1),(122,395,1),(122,394,1),
    (121.6,393.25,1),(121,392.8,1),(120,392.75,1),(119.1,393.25,1),(118.1,394,1),
    (117,394.2,0),(116,394.66,2),(115.5,395.13,2),(114.35,395.18,2),(113.75,394.87,1),
    (112.9,394.85,1),(112.2,395.22,1),(111.8,395.78,0),(106,396.53,0),(98,397.8,0),
    (91,398.8,0),(88,399,0),(87.5,399.22,2),(86.9,399.1,2),(85.9,399.07,1),
    (85.4,399.21,1),(83,399.36,0),(72,399.7,0),(62,399.83,2),(.01,399.83,2)]
lathe('Low curved incense bronze saucer',dish,[metal,polish,inset],320)
drips=[(-2.8,34,3.7,4.4,.3),(-2.3,78,6,4.8,2),(-2.10,37,3.5,3.1,1.4),(-1.69,15,5.2,4.2,1),
       (-1.31,35,4.0,3.9,1.6),(-.88,94,5.3,4.8,1.75),(-.64,48,3.6,3.1,2.4),(-.32,13,3,2.9,1.25),
       (.84,52,6,2.5,1.36),(1.5,23,6,2.8,1),(2,44,4,3.5,1),(2.73,61,5,3.3,2)]
def rim(a):return 228.8+1.5*sin(3*a+1)+1.4*sin(5*a-.68)+.94*cos(7*a+1.7)+.45*cos(11*a)+.35*sin(15*a+.77)+.25*cos(19*a+2.8)
def cut(a):return .54*sin(5*a+.36)+.31*sin(8*a+1.35)+.32*cos(3*a+.91)
def side(d):
    def sample(a):
        v=rim(a)+d
        r=62.6+cut(a)+.17*cos(d/28+a*6)+.16*sin(d*.11+a*4)+.14*sin(26*a+.1*d)
        r+=.99*exp(-((d-6)/4)**2)
        for pos,l,w,strength,phase in drips:
            if d>l+13:continue
            dist=abs((a-pos+pi)%tau-pi)*63
            if dist>25:continue
            x=63*((a-pos+pi)%tau-pi)+1.2*sin(d*.13+phase)+.72*cos(d*.25+phase)-d*.036*sin(phase*6)
            start=exp(-((d-3)/7)**2)
            end=exp(-((d-l)/(w*1.6))**2)
            width=w*(.8+.44*end+.65*start+.07*cos(d*.3))
            t=x*x/(width**2)+(max(0,d-l)/(w*1.73))**2
            profile=max(0,1-t)**.77
            r+=strength*(.75+.57*end+.21*start)*profile
        return (r,v)
    return sample
def fix(r,v):return (lambda a:(r,v),0)
rings=[fix(.01,400),fix(59,400),fix(61.75,399.9),fix(62.35,398.99)]
rings+=[(side(d),0) for d in [162,150,139,131,118,112]]
rings+=[(side(d/2),0) for d in range(217,6,-1)]
def lip(u):
    def sample(a):
        x,y=side(3.5)(a)
        return x*(1-u*.079)+.9*sin(u*pi*1.63), y-3.5*sin(u*pi*.5)-.55*u
    return sample
rings+=[(lip(k*.125),0) for k in range(1,9)]
def top(r,v,dev):
    return (lambda a:(r+cut(a)*dev, v+(rim(a)-228.8)*dev),0)
rings+=[top(55,228.8,.95),top(52,229.35,.88),top(49,231.1,.61),top(46,232.8,.39),top(43,234.1,.24),top(38,235.9,.15),top(31,236.6,.051),fix(.01,236.7)]
surface("Hand poured pillar with solidified wax trails",rings,[wax],360,warm=True)
lathe('Pool with rolled meniscus',[(.001,236.32,0),(39,236.25,0),(43.3,234.45,0),(43.3,233.88,0),(42.7,233.62,0),(41,234.42,0),(39,234.87,0),(31,235,0),(8,235,0),(4,234.6,0),(.001,234,0)],[lake])
def wickline(t):
    return xyz(1.35*sin(t*pi*1.40)-.716*t,0,237-26*t)
def cord(name,xyzs,radius,material):
    crv=bpy.data.curves.new(name,'CURVE');crv.dimensions="3D";crv.bevel_depth=radius*.01;crv.bevel_resolution=3;crv.resolution_u=2;crv.use_fill_caps=True
    spline=crv.splines.new("POLY");spline.points.add(len(xyzs)-1)
    for p,co in zip(spline.points,xyzs):p.co=(*co,1)
    crv.materials.append(material);obj(crv)
cord("Black cotton wick",[wickline(j/50) for j in range(51)],1.85,charcoal)
for k in range(8):
    path=[]
    for j in range(101):
        t=j*.01;angle=k*pi/4+21*t
        path.append( wickline(t)+Vector((.016*cos(angle),.016*sin(angle),0)) )
    cord("Twisted thread",path,.61,fibre if k%4==0 else charcoal)
bpy.ops.mesh.primitive_uv_sphere_add(segments=32,ring_count=12,radius=.023,location=wickline(1))
tip=bpy.context.object;tip.name="Wick tip";tip.data.materials.append(ash)
def lamp(name,place,color,power,size,ratio=1,point=False):
    l=obj(bpy.data.lights.new(name,'POINT' if point else 'AREA'))
    l.location=xyz(*place);l.data.color=color;l.data.energy=power
    if point:l.data.shadow_soft_size=size
    else:
        l.data.shape='RECTANGLE';l.data.size=size;l.data.size_y=size*ratio
        l.rotation_euler=(xyz(0,0,315)-l.location).to_track_quat('-Z','Y').to_euler()
    return l
lamp('Moon behind',(-215,210,130),(.40,.60,1),93,1.6,2)
lamp('Night sky',(185,-10,20),(.46,.58,.92),50,1.5,3)
lamp('Lantern edge',(-285,-110,248),(1,.497,.174),15,.3,9)
lamp('Night fill',(90,-320,255),(.34,.485,.71),25,3,1.25)
lamp('Opposite edge',(230,-136,225),(1,.67,.37),7,.22,8)
point=lamp("Simulated flame as light only",(0,0,185),(1,.446,.106),0,.132,point=True)
key=lamp("Warm bounce",(-154,-158,201),(1,.486,.155),0,1.25,1.63)
rimlight=lamp("Back glow",(95,107,192),(1,.485,.177),0,.57,1.88)
reflection=lamp('Streak on liquid',(-4,115,211),(1,.54,.155),0,.098,4.3)
reflection.rotation_euler=(xyz(0,0,235)-reflection.location).to_track_quat('-Z','Y').to_euler()
reflection.data.diffuse_factor=0.04
lamp('Bronze edge',(115,-180,348),(.78,.8,1),1,.24,3.2)
bpy.context.view_layer.update()
for pt in [wickline(1),xyz(0,0,235),xyz(-122,0,394),xyz(0,-85,415)]:
    loc=world_to_camera_view(s,cam,pt)
    print("PROJECTION",loc.x*480,(1-loc.y)*480,flush=True)
def lighting(on):
    p.inputs['Emission Strength'].default_value=1.78 if on else 0.
    point.data.energy=19 if on else 0.
    reflection.data.energy=4 if on else 0.
    key.data.energy=54 if on else 0.
    rimlight.data.energy=25 if on else 0.
for mode in modes:
    if mode=='blend':
        s.frame_start=1
        s.frame_end=2
        for frame,lit in [(1,True),(2,False)]:
            lighting(lit)
            p.inputs['Emission Strength'].keyframe_insert(data_path="default_value",frame=frame)
            for light in [point,reflection,key,rimlight]:
                light.data.keyframe_insert(data_path="energy",frame=frame)
            s.timeline_markers.new("Lit" if lit else "Extinguished",frame=frame)
        s.frame_set(1)
        s.render.filepath="//wax-"
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(root,"wax.blend"),compress=True)
        continue
    assert mode in ('lit','dark')
    lighting(mode=='lit')
    s.render.filepath=os.path.join(root,("" if resolution>=960 else "test-")+mode+".png")
    bpy.ops.render.render(write_still=True)
