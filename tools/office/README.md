# المكتب

يبني المكان ببلندر (`bpy` 5.3.1). `office.py` الجدران والمكاتب والحواسيب، و`furnish.py` الأثاث، و`people.py` الأجسام، و`look.py` الصور.

    node art/draw.mjs OUT FONTS
    PROPS=… ART=… PEOPLE=… SCENE=break|work python look.py OUT 14 break_ island

المصادر (ما محفوظة هنا بعد):
- الأجسام والحركات: Microsoft Rocketbox، رخصة MIT، لازم ينحط نصها ويا اللعبة. الموت والمسدس: Mesh2Motion، CC0.
- الأثاث: Poly Haven (عن طريق ChrisWu132/real-3d-models)، وmintdotgg/mint-simulator-objects، وNieb، وloafbrr_1 (snackies)، كلها CC0.

بعد البناء: `gltf-transform meshopt` لكل glb، وبعدها `gzip -9n` ويصير `public/office/NAME.bin` (و`office.json` يصير `plan.bin`، و`shell.jpg` يصير `shell.bin` بلا gzip). الحركات تصغر ست مرات هيچ.
