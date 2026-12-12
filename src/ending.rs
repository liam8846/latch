mod playback;
use bevy::prelude::*;
pub use playback::{play, prepare};

const ORIGIN: Vec3 = Vec3::new(80.0, 0.0, 0.0);
const LENGTH: f32 = 13.0;

#[derive(Component)]
pub(crate) enum Motion {
    Hull,
    Fog(f32),
    Steam(f32, f32),
    Ripple(Vec3, f32),
}

#[derive(Resource, Default)]
pub struct Film {
    time: f32,
    stage: Option<Entity>,
}

struct Set<'a, 'w, 's> {
    commands: &'a mut Commands<'w, 's>,
    parent: Entity,
    cube: Handle<Mesh>,
    ball: Handle<Mesh>,
    drum: Handle<Mesh>,
}

impl Set<'_, '_, '_> {
    /// 以公尺指定佈景或船身局部座標，Y 向上，攝影機由 +Z 望向碼頭。
    fn prop(
        &mut self,
        mesh: &Handle<Mesh>,
        material: &Handle<StandardMaterial>,
        transform: Transform,
    ) -> Entity {
        self.commands
            .spawn((
                Mesh3d(mesh.clone()),
                MeshMaterial3d(material.clone()),
                transform,
                ChildOf(self.parent),
            ))
            .id()
    }

    /// 放置長方體，三軸尺寸是公尺。
    fn block(&mut self, at: [f32; 3], size: [f32; 3], mat: &Handle<StandardMaterial>) -> Entity {
        self.prop(
            &self.cube.clone(),
            mat,
            Transform::from_translation(at.into()).with_scale(size.into()),
        )
    }

    /// 放置橢球體，三軸半徑是公尺。
    fn oval(&mut self, at: [f32; 3], size: [f32; 3], mat: &Handle<StandardMaterial>) -> Entity {
        self.prop(
            &self.ball.clone(),
            mat,
            Transform::from_translation(at.into()).with_scale(size.into()),
        )
    }

    /// 放置直立圓柱，半徑和高度是公尺。
    fn post(&mut self, at: [f32; 3], r: f32, h: f32, mat: &Handle<StandardMaterial>) -> Entity {
        self.prop(
            &self.drum.clone(),
            mat,
            Transform::from_translation(at.into()).with_scale(Vec3::new(r, h, r)),
        )
    }

    /// 將單位圓柱對齊兩端，端點使用局部公尺座標。
    fn rod(&mut self, a: Vec3, b: Vec3, r: f32, mat: &Handle<StandardMaterial>) {
        let v = b - a;
        self.prop(
            &self.drum.clone(),
            mat,
            Transform::from_translation((a + b) * 0.5)
                .with_rotation(Quat::from_rotation_arc(Vec3::Y, v.normalize()))
                .with_scale(Vec3::new(r, v.length(), r)),
        );
    }

    /// 在局部座標配置燈光，強度單位為流明。
    fn light(&mut self, at: [f32; 3], color: Color, intensity: f32) {
        self.commands.spawn((
            PointLight {
                color,
                intensity,
                range: 14.0,
                radius: 0.24,
                ..default()
            },
            Transform::from_translation(at.into()),
            ChildOf(self.parent),
        ));
    }
}

struct Finish {
    navy: Handle<StandardMaterial>,
    enamel: Handle<StandardMaterial>,
    gold: Handle<StandardMaterial>,
    glow: Handle<StandardMaterial>,
    wood: Handle<StandardMaterial>,
    black: Handle<StandardMaterial>,
}

/// 首次離場才建立獨立船景，重播沿用同一組網格與材質。
fn build(
    commands: &mut Commands,
    meshes: &mut Assets<Mesh>,
    mats: &mut Assets<StandardMaterial>,
    assets: &AssetServer,
) -> Entity {
    let root = commands
        .spawn((Transform::from_translation(ORIGIN), Visibility::Visible))
        .id();
    let mut set = Set {
        commands,
        parent: root,
        cube: meshes.add(Cuboid::new(1., 1., 1.)),
        ball: meshes.add(Sphere::new(1.).mesh().uv(24, 14)),
        drum: meshes.add(Cylinder::new(1., 1.)),
    };
    let mut paint = |r, g, b, rough| {
        mats.add(StandardMaterial {
            base_color: Color::srgb(r, g, b),
            perceptual_roughness: rough,
            ..default()
        })
    };
    let navy = paint(0.055, 0.16, 0.23, 0.32);
    let enamel = paint(0.9, 0.86, 0.72, 0.25);
    let black = paint(0.024, 0.033, 0.049, 0.86);
    let gold = paint(0.72, 0.43, 0.14, 0.27);

    let wood = mats.add(StandardMaterial {
        base_color_texture: Some(assets.load("textures/american_walnut_veneer/diffuse.jpg")),
        base_color: Color::srgb(0.8, 0.58, 0.39),
        ..default()
    });
    let mut lit = |r, g, b| {
        mats.add(StandardMaterial {
            base_color: Color::srgb(r, g, b),
            unlit: true,
            ..default()
        })
    };
    let glow = lit(1.0, 0.77, 0.40);
    let moon = lit(0.91, 0.92, 0.84);
    let water = lit(0.043, 0.105, 0.155);
    let sky = lit(0.075, 0.16, 0.24);
    let hills = lit(0.045, 0.095, 0.15);
    let foam = lit(0.12, 0.25, 0.32);
    let amber = lit(0.49, 0.34, 0.18);
    let p = Finish {
        navy,
        enamel,
        gold,
        glow,
        wood,
        black,
    };
    set.block([0., -0.08, 0.], [65., 0.15, 68.], &water);
    set.block([0., 10., -31.], [110., 46., 0.2], &sky);
    for x in [-32., 32.] {
        set.block([x, 10., 0.], [0.25, 46., 68.], &sky);
    }
    set.block([0., 31., 0.], [68., 0.1, 68.], &sky);
    let star = lit(0.61, 0.73, 0.79);
    for i in 0..72 {
        let n = i as f32;
        let r = 0.018 + 0.02 * (n * 0.43).fract();
        set.oval(
            [30. * (n * 2.4).cos(), 3. + (n * 0.618).fract() * 14., -26.],
            [r; 3],
            &star,
        );
    }
    set.oval([-10., 7.5, -23.], [1.6, 1.6, 0.25], &moon);
    for i in 0..18 {
        let x = i as f32 * 3. - 25.;
        set.oval([x, -0.6, -19.], [5., 1.8 + (x * 2.).sin(), 3.], &hills);
        set.oval([x, 0.27, -14.], [0.07, 0.05, 0.05], &p.glow);
    }
    for i in 0..158 {
        let n = i as f32;
        let x = (n * 2.4).sin() * if i % 3 == 0 { 2.6 } else { 9. };
        let at = Vec3::new(x, 0.008, 2.1 + (n * 0.618).fract() * 9.);
        let id = set.oval(
            at.to_array(),
            [0.25, 0.009, 0.025],
            if x.abs() < 2.7 { &amber } else { &foam },
        );
        set.commands.entity(id).insert(Motion::Ripple(at, n));
    }
    for i in 0..20 {
        set.block(
            [-3.3, 0.65, 2.7 + i as f32 * 0.37],
            [2.25, 0.15, 0.36],
            &p.wood,
        );
    }
    for x in [-4.32, -2.28] {
        for z in [3., 6.] {
            for step in 0..6 {
                let point = |i: f32| {
                    Vec3::new(
                        x,
                        1.28 - 0.22 * (i * std::f32::consts::PI / 6.).sin(),
                        z + i * 0.5,
                    )
                };
                set.rod(point(step as f32), point(step as f32 + 1.), 0.024, &p.wood);
            }
        }
    }
    for z in [3., 6., 9.] {
        for x in [-4.32, -2.28] {
            set.post([x, 0.74, z], 0.103, 1.53, &p.wood);
            set.post([x, 1.48, z], 0.106, 0.07, &p.gold);
        }
    }
    set.light([-2., 6., 5.], Color::srgb(0.52, 0.72, 1.), 5600.);
    let haze = mats.add(StandardMaterial {
        base_color: Color::srgba(0.51, 0.67, 0.76, 0.075),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        ..default()
    });
    for i in 0..20 {
        let phase = i as f32;
        let fog = set.oval(
            [0., 0.25 + phase.sin() * 0.32, -4. - phase * 0.43],
            [6., 0.62 + phase.cos() * 0.28, 1.1],
            &haze,
        );
        set.commands.entity(fog).insert(Motion::Fog(phase));
    }
    let hull = set
        .commands
        .spawn((
            Transform::default(),
            Visibility::Inherited,
            Motion::Hull,
            ChildOf(root),
        ))
        .id();
    set.parent = hull;
    ferry(&mut set, &p, meshes);
    tea(&mut set, &p, meshes, mats);
    root
}

/// 船身長軸沿 X，甲板高 1.10 公尺。船舷與艙燈跟隨同一船身擺動。
fn ferry(set: &mut Set, p: &Finish, meshes: &mut Assets<Mesh>) {
    set.oval([0., 0.53, 0.], [5.9, 0.54, 1.88], &p.navy);
    set.block([0., 0.65, 0.], [9.8, 0.84, 3.26], &p.navy);
    set.block([0., 1.04, 0.], [10.1, 0.12, 3.38], &p.wood);
    set.block([0., 0.92, 1.71], [9.95, 0.092, 0.12], &p.enamel);
    set.block([0., 0.45, 1.83], [9.8, 0.085, 0.09], &p.gold);
    set.block([0.38, 2.06, -0.65], [6.6, 1.9, 1.68], &p.enamel);
    set.block([0.38, 3.04, -0.62], [7.05, 0.16, 2.06], &p.navy);
    set.block([0.38, 2.94, 0.38], [6.95, 0.045, 0.035], &p.gold);
    for i in 0..7 {
        let x = i as f32 * 0.89 - 2.29;
        set.block([x, 2.28, 0.204], [0.74, 0.81, 0.06], &p.wood);
        set.block([x, 2.28, 0.242], [0.65, 0.72, 0.03], &p.glow);
        set.block([x, 2.28, 0.264], [0.038, 0.74, 0.025], &p.wood);
        set.block([x, 2.45, 0.264], [0.69, 0.04, 0.026], &p.wood);
    }
    set.post([1.9, 3.65, -0.76], 0.41, 1.24, &p.black);
    set.post([1.9, 3.85, -0.76], 0.415, 0.22, &p.gold);
    set.post([1.9, 4.25, -0.76], 0.47, 0.12, &p.black);
    set.post([-1.4, 3.97, -0.55], 0.043, 1.9, &p.wood);
    set.oval([-1.4, 4.96, -0.55], [0.1; 3], &p.glow);
    for x in [-3.7, 3.99] {
        set.post([x, 1.68, 0.92], 0.035, 1.2, &p.navy);
        set.post([x, 2.28, 0.92], 0.135, 0.045, &p.gold);
        set.post([x, 2.42, 0.92], 0.105, 0.24, &p.glow);
        set.post([x, 2.55, 0.92], 0.14, 0.05, &p.gold);
        set.light([x, 2.37, 1.22], Color::srgb(1., 0.63, 0.24), 160.);
    }
    let ring = meshes.add(Torus::new(0.19, 0.31));
    for x in [-4.2, -1.76, 1.75, 4.1] {
        set.prop(
            &ring,
            &p.enamel,
            Transform::from_xyz(x, 0.72, 1.94)
                .with_rotation(Quat::from_rotation_x(std::f32::consts::FRAC_PI_2)),
        );
        for sign in [-1., 1.] {
            set.block([x + sign * 0.25, 0.72, 1.94], [0.14, 0.12, 0.14], &p.gold);
        }
    }
    for side in [-1., 1.] {
        for i in 0..5 {
            set.post(
                [side * (1.35 + i as f32 * 0.87), 1.47, 1.58],
                0.021,
                0.76,
                &p.enamel,
            );
        }
        set.block([side * 3.09, 1.86, 1.58], [3.52, 0.038, 0.038], &p.gold);
    }
    set.light([0.45, 2.64, 1.29], Color::srgb(1., 0.73, 0.44), 275.);
    set.light([-3.1, 2.5, 1.1], Color::srgb(1., 0.63, 0.35), 520.);
}

/// 甲板桌面高 1.87 公尺，茶具的尺寸和鈷藍雙紋呼應書房。
fn tea(set: &mut Set, p: &Finish, meshes: &mut Assets<Mesh>, mats: &mut Assets<StandardMaterial>) {
    set.post([0., 1.46, 1.08], 0.09, 0.78, &p.navy);
    set.post([0., 1.813, 1.08], 0.585, 0.065, &p.gold);
    set.post([0., 1.847, 1.08], 0.59, 0.046, &p.wood);
    let wax = mats.add(StandardMaterial {
        base_color: Color::srgb(0.52, 0.074, 0.035),
        perceptual_roughness: 0.48,
        ..default()
    });
    set.block([-0.05, 1.874, 1.32], [0.245, 0.006, 0.122], &p.enamel);
    set.post([-0.05, 1.88, 1.32], 0.022, 0.006, &wax);
    for sign in [-1., 1.] {
        set.rod(
            Vec3::new(-0.05 + 0.121 * sign, 1.878, 1.259),
            Vec3::new(-0.05, 1.878, 1.32),
            0.0012,
            &p.gold,
        );
    }
    set.light([-0.29, 2.28, 1.38], Color::srgb(1., 0.66, 0.36), 18.);
    let lip = meshes.add(Torus::new(0.067, 0.076));
    let handle = meshes.add(Torus::new(0.032, 0.043));
    let brew = mats.add(StandardMaterial {
        base_color: Color::srgb(0.26, 0.085, 0.019),
        perceptual_roughness: 0.32,
        unlit: true,
        ..default()
    });
    let mist = mats.add(StandardMaterial {
        base_color: Color::srgba(0.97, 0.95, 0.90, 0.095),
        unlit: true,
        alpha_mode: AlphaMode::Blend,
        ..default()
    });
    for side in [-1., 1.] {
        let x = side * 0.18;
        let z = 1.08 + side * 0.045;
        set.post([x, 1.88, z], 0.137, 0.02, &p.enamel);
        set.post([x, 1.891, z], 0.12, 0.003, &p.navy);
        set.post([x, 1.894, z], 0.116, 0.004, &p.enamel);
        set.post([x, 1.96, z], 0.074, 0.13, &p.enamel);
        for y in [2.001, 2.011] {
            set.post([x, y, z], 0.075, 0.004, &p.navy);
        }
        set.post([x, 2.026, z], 0.069, 0.003, &brew);
        set.prop(&lip, &p.enamel, Transform::from_xyz(x, 2.029, z));
        set.prop(
            &handle,
            &p.enamel,
            Transform::from_xyz(x + side * 0.094, 1.963, z)
                .with_rotation(Quat::from_rotation_x(std::f32::consts::FRAC_PI_2)),
        );
        for i in 0..12 {
            let wisp = set.oval([x, 2.06, z], [0.012, 0.034, 0.009], &mist);
            set.commands
                .entity(wisp)
                .insert(Motion::Steam(side, i as f32 / 12.));
        }
    }
    set.post([-0.53, 2.20, 0.77], 0.014, 1.94, &p.gold);
    let canopy = meshes.add(Cone::new(0.83, 0.33));
    set.prop(&canopy, &p.black, Transform::from_xyz(-0.53, 2.915, 0.77));
    for i in 0..12 {
        let a = std::f32::consts::TAU * i as f32 / 12.;
        let end = Vec3::new(-0.53 + 0.83 * a.cos(), 2.75, 0.77 + 0.83 * a.sin());
        set.rod(Vec3::new(-0.53, 3.085, 0.77), end, 0.006, &p.navy);
        set.oval(end.to_array(), [0.013; 3], &p.gold);
    }
}
