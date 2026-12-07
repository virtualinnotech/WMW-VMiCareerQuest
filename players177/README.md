# Player characters (177, 179)

The student plays as one of sixteen kids, chosen on the character select page
(home179). kid01-08 come from the "Mega Bundle Stylized Children Characters"
pack, in the order of the character select art:

| id | look |
| --- | --- |
| kid01 | denim jacket, white hoodie, jeans, ponytail |
| kid02 | yellow hoodie, daisy tee, jeans |
| kid03 | blue and white hoodie, shorts |
| kid04 | varsity jacket, white hoodie, black pants |
| kid05 | purple hoodie, denim shorts |
| kid06 | cap, blue jacket, black pants |
| kid07 | varsity jacket, green hoodie |
| kid08 | olive jacket, khaki cargo pants |

kid09-16 are a redesigned lineup (supplied 2026-12-07), each made from the
kid eight places before it (kid09 from kid01, and so on). They keep that
kid's rig, skin binds, animations and body bounds, so game scale, centering,
gait speed and falls are the same (fall173/fall.js gives kid09 kid01's fall,
and so on). The character page shows their names:

| id | name | look |
| --- | --- | --- |
| kid09 | Maya | High puff, cropped rust corduroy overshirt, butter hoodie, indigo jeans |
| kid10 | Mei | Asymmetric half-up lob, brass barrettes, coral zip hoodie, graphic tee |
| kid11 | Theo | Ribbed beanie, green mountain-print hoodie, khaki shorts |
| kid12 | Rafael | Swept crop, rectangular glasses, forest varsity jacket, dark trousers |
| kid13 | Hana | Chin-length side-parted bob, gold barrettes, berry sweatshirt and slate shorts |
| kid14 | Miles | Short twists beneath a backward cap, ochre jacket, mountain tee and cargos |
| kid15 | Julian | Short swept side part, plum plaid overshirt with a collar over a sky hoodie |
| kid16 | Priya | Crown knot and side braid, long plum knit hoodie, crossbody pouch, blue-gray cargos |

The pack build instructions below make kid01-08. kid09-16 (and their crowd
copies) were edited outside that build: keep each playable GLB with its
matching crowd GLB.

Every kid is reshaped to kid04's proportions (smaller head, arms, legs and
torso matched, torso and limbs slimmed; hands, measured on the mesh, go only
part of the way so they don't look tiny in puffy sleeves); kid04 itself is
unchanged. Kids are drawn at 78% of the adults' height (KID_RATIO178 in
venue-frame.html); ride poses fit a kid rider (visitors100/scooter.js).

The venue crowd is made of the kids too (with the 50 purple volunteers and
20 adult chaperones), looking exactly like their characters. It uses
`kidNN-crowd.glb`: a 1024 texture, idle and walk only, and three meshes: the
full original mesh for close by, and 15,000 and 5,000 triangles (`@lod1`,
`@lod2`, face and hands kept detailed in the first) for the middle and far
distances; the game uses these instead of simplifying the mesh itself.

Thirteen more kids from the supplied "NPC's" pack are only ever in the crowd
(`npc01-crowd.glb` ... `npc13-crowd.glb`; npc02 is the denim boy). They keep
their own faces and clothes, but like the kids students pick from they are
reshaped to kid04's proportions and drawn at the same height; their textures
are brightened a little to match the kids. Built by
`tools/build_npcs.py` (shared steps in `tools/rigtools.py`):

```
blender -b --factory-startup --python tools/build_npcs.py -- <NPC pack folder> <kids pack folder> .
```

Each uses its own idle and walk except npc01 (no idle: kid01's) and npc06 (no
clips: kid04's), retargeted bone by bone. Rigs that face sideways are turned
forward; clips that face sideways (npc04, npc08) are turned by their hips; and
clips placed for a rig with its feet at 0 (npc01-03) have their hips moved so
they stand on the T-pose soles, which the game puts on the floor.

npc06 (the schoolboy) had a painted open mouth; `tools/close_mouth.py` closes it
(rebuilt surface, repainted skin, a thin smile line), and his neck shrinks
with his head so his face keeps its shape.

Every crowd idle (the kids' crowd copies and the NPCs) keeps only a third of
its motion (`rigtools.calm`), so the crowd stands quietly without heavy
breathing; the kids students play as keep their full idle.

The student's own character is never in the crowd: the crowd is built from
every kid except the one they chose (`assignCrowdModels` in venue-frame.html).

Walking speed comes from the feet: the game measures how fast each kid's
planted foot moves in walk, run and backward walk (gait179) and moves the
body at exactly that speed times the clip's playback rate, so feet never
slide. Crowd kids walk at their own stride with the adults' step pace.

Clips, by the names the game picks: `idle`, `walk` (W), `walk_backward`
(Walking played in reverse, S), `run` (Slow Run, Shift + W; kids 03, 05 and
08 have none in the pack, so they borrow kid04's or kid01's, retargeted bone
by bone; kid02's idle is kid01's Standing Idle, since her own leaned back and
breathed hard) and `cheer` (a wave or a jump; no longer played: the character
page keeps every kid in their idle). Falls use `fall173/kidNN-fall.json`.

To rebuild from the pack (unzip its GLB.zip and ANIMATIONS.zip into one folder):

```
blender -b --factory-startup --python tools/build_kids.py -- <pack folder> .
python3 ../fall173/tools/retarget.py <folder with fall.json, getting_up.json, gltf_math.py> kid01.glb ../fall173/kid01-fall.json
```

(the second line once per kid). build_kids.py also writes the `-crowd` copies. Each kid's mesh and skeleton come from its
T-Pose FBX, the texture from the pack's GLB, and the clips from its own FBX
animations, all through the same importer, so the clips match the bind pose.
Where a relaxed idle or a stride tilts the shoes below the T-pose soles, the
build raises the whole rig (0.2 to 1.4 cm) so the lowest points of idle, walk
and run average out on the floor. Meshes are Draco-compressed (about 1 MB a
kid).

## The denim boy

`player_boy.glb` is the earlier supplied boy (denim jacket, white tee, black
cargo pants). He is no longer on the character select page; he stands in if
the chosen kid can't load (and Brad if he can't either). Clips: idle, walk,
walk_backward, run, sit. Falls use `fall173/player_boy-fall.json`. His hands
have only index-finger bones, so ride and vehicle poses use the index knuckle
where Brad's rig used the middle one.

```
blender -b --factory-startup --python tools/assemble_boy.py -- <glb folder> <Texture.png> player_boy.glb ./fall173/player_boy-fall.json
python3 ../fall173/tools/retarget.py <folder with fall.json, getting_up.json, gltf_math.py> player_boy.glb ../fall173/player_boy-fall.json
```

His supplied T-pose is centred on his hips, but the clips stand him on the
floor, so the build raises the bind pose (by about 0.93) until his soles in
idle, walk and run sit on the bind soles; the game stands the bind soles on
the floor. Retarget the falls against the built `player_boy.glb`, not the
supplied T-Pose, so they use the same height.

Removed from the game (193): npc01 (pink sunflower shirt and headband) and npc06
(the schoolboy in a uniform and striped tie) are no longer loaded or placed in
the crowd (`NPC_REMOVED193` in venue-frame.html). Their files stay here so they
can be restored by deleting them from that list.
