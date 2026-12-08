"""Optional standalone Blender CPU test. Creates a synthetic two-bone setup."""
import math
import sys
from pathlib import Path
import bpy

target = Path(sys.argv[sys.argv.index("--") + 1])
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.fps = 30
scene.frame_end = 12
bpy.ops.object.armature_add(enter_editmode=True)
rig = bpy.context.object
rig.name = "Open Fuzz test armature"
bones = rig.data.edit_bones
root = bones[0]
root.name = "Body"
head = bones.new("Head")
head.head = (0,0,1)
head.tail = (0,0,1.8)
head.parent = root
bpy.ops.object.mode_set(mode="POSE")
joint = rig.pose.bones["Head"]
joint.rotation_mode = "XYZ"
for frame, degrees in [(1,0),(6,20),(12,-12)]:
    joint.rotation_euler.y = math.radians(degrees)
    joint.keyframe_insert(data_path="rotation_euler",frame=frame)
scene.frame_set(6)
assert abs(joint.rotation_euler.y-math.radians(20))<.001
bpy.ops.object.mode_set(mode="OBJECT")
bpy.ops.wm.save_as_mainfile(filepath=str(target))
print("BLENDER_SMOKE_OK — 2 bones, 3 keyframes, frame 6 verified")
