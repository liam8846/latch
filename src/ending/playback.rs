use super::{Film, LENGTH, Motion, ORIGIN, build};
use crate::{Screen, Session, player::Player};
use bevy::prelude::*;

type MovingProps<'w, 's> =
    Query<'w, 's, (&'static Motion, &'static mut Transform), Without<Player>>;

/// 以秒計算鏡頭，先沿碼頭推進，再切到船上由傘沿搖向兩只杯子。
fn shot(t: f32) -> Transform {
    let ease = |x: f32| {
        let u = x.clamp(0., 1.);
        u * u * (3. - 2. * u)
    };
    let (eye, aim) = if t < 6. {
        let u = ease(t / 6.);
        (
            Vec3::new(-3.3 + u * 0.6, 2.35, 10.8 - 4.6 * u),
            Vec3::new(-0.9 * u, 1.72 + 0.27 * u, 0.),
        )
    } else {
        let u = ease((t - 6.) / 6.8);
        (
            Vec3::new(0.96 - 0.83 * u, 2.37 - 0.12 * u, 3.35 - 1.56 * u),
            Vec3::new(-0.41 * (1. - u), 2.49 - 0.48 * u, 1.08),
        )
    };
    Transform::from_translation(ORIGIN + eye).looking_at(ORIGIN + aim, Vec3::Y)
}

/// 只在首次進入結局時配置舞台，離場後隱藏並保留給重播。
pub fn prepare(
    mut commands: Commands,
    session: Res<Session>,
    mut film: ResMut<Film>,
    mut meshes: ResMut<Assets<Mesh>>,
    mut mats: ResMut<Assets<StandardMaterial>>,
    assets: Res<AssetServer>,
) {
    if !session.is_changed() {
        return;
    }
    if session.screen == Screen::Ending && film.stage.is_none() {
        film.stage = Some(build(&mut commands, &mut meshes, &mut mats, &assets));
    }
    if let Some(root) = film.stage {
        let visible = matches!(session.screen, Screen::Ending | Screen::Won);
        commands.entity(root).insert(if visible {
            Visibility::Visible
        } else {
            Visibility::Hidden
        });
    }
}

/// 以遊戲秒數更新船身起伏、蒸氣與水面反光。暫停時保留播放進度。
pub fn play(
    time: Res<Time>,
    mut session: ResMut<Session>,
    mut film: ResMut<Film>,
    mut camera: Query<&mut Transform, With<Player>>,
    mut props: MovingProps,
) {
    let skipped = session.screen == Screen::Won && film.time > 0.;
    if session.screen != Screen::Ending && !skipped {
        if session.screen != Screen::Paused && film.time != 0. {
            film.time = 0.;
        }
        return;
    }
    let Ok(mut camera) = camera.single_mut() else {
        return;
    };
    film.time = if skipped {
        LENGTH
    } else {
        (film.time + time.delta_secs()).min(LENGTH)
    };
    let t = film.time;
    *camera = shot(t);
    for (motion, mut transform) in &mut props {
        match *motion {
            Motion::Fog(phase) => {
                transform.translation.x = 13. * (phase * 2.4).sin() + 0.12 * t;
            }
            Motion::Hull => {
                transform.translation.x = -2.2 * (1. - t / 6.).max(0.).powi(2);
                transform.translation.y = 0.032 * (t * 1.57).sin();
                transform.rotation = Quat::from_rotation_z(0.009 * (t * 1.1).sin());
            }
            Motion::Steam(side, phase) => {
                let u = (t * 0.47 + phase).fract();
                let drift = (t * 2.4 + u * 6. + side).sin();
                transform.translation = Vec3::new(
                    side * 0.18 + drift * 0.032 * u + u * u * 0.032,
                    2.045 + 0.29 * u,
                    1.08 + side * 0.045,
                );
                transform.rotation = Quat::from_rotation_z(-0.31 * drift);
                transform.scale = Vec3::new(0.009 + 0.014 * u, 0.047, 0.01)
                    * (std::f32::consts::PI * u).sin().max(0.001);
            }
            Motion::Ripple(at, phase) => {
                transform.translation.x = at.x + 0.13 * (t * 1.27 + phase).sin();
                transform.scale.x = 0.21 + 0.18 * (t * 2.1 + phase).cos();
            }
        }
    }
    if t >= LENGTH {
        film.time = 0.;
        session.screen = Screen::Won;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pause_skip_and_replay_preserve_the_correct_camera_pose() {
        let mut app = App::new();
        let mut time = Time::<()>::default();
        time.advance_by(std::time::Duration::from_secs(1));
        app.insert_resource(time)
            .init_resource::<Film>()
            .insert_resource(Session {
                screen: Screen::Ending,
                ..default()
            })
            .add_systems(Update, play);
        let camera = app
            .world_mut()
            .spawn((Transform::default(), Player { yaw: 0., pitch: 0. }))
            .id();
        for (screen, expected) in [
            (Screen::Ending, 1.),
            (Screen::Paused, 1.),
            (Screen::Ending, 2.),
            (Screen::Won, LENGTH),
            (Screen::Won, LENGTH),
            (Screen::Ending, 1.),
        ] {
            app.world_mut().resource_mut::<Session>().screen = screen;
            app.update();
            let pose = app.world().get::<Transform>(camera).unwrap();
            assert!(pose.translation.distance(shot(expected).translation) < 1e-5);
        }
        for _ in 1..13 {
            app.update();
        }
        assert_eq!(app.world().resource::<Session>().screen, Screen::Won);
        assert_eq!(app.world().resource::<Film>().time, 0.);
    }

    #[test]
    fn camera_tracks_both_shots_and_finishes_above_tea() {
        for frame in 0..=780 {
            let pose = shot(frame as f32 / 60.);
            assert!(pose.rotation.is_normalized() && pose.translation.is_finite());
            assert!(pose.translation.y > 2.);
        }
        let last = shot(LENGTH);
        let target = (ORIGIN + Vec3::new(0., 2.01, 1.08) - last.translation).normalize();
        assert!(last.forward().dot(target) > 0.999);
    }
}
