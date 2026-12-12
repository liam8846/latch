use super::*;

fn game(progress: Progress) -> App {
    let mut app = App::new();
    app.insert_resource(Session {
        screen: Screen::Playing,
        progress,
        ..Default::default()
    })
    .init_resource::<UiCommands>()
    .init_resource::<Focus>()
    .init_resource::<HeldProp>()
    .init_resource::<PhysicsReset>()
    .init_resource::<ButtonInput<KeyCode>>()
    .add_systems(Update, act);
    app
}

fn dispatch(app: &mut App, command: UiCommand) {
    app.world_mut()
        .resource_mut::<UiCommands>()
        .0
        .push_back(command);
    app.update();
}

fn use_target(app: &mut App, target: Target) {
    app.world_mut().resource_mut::<Focus>().0 = Some(FocusTarget::Static(target));
    dispatch(app, UiCommand::Interact);
}

fn state(app: &App) -> &Session {
    app.world().resource::<Session>()
}

fn notice(app: &App) -> MessageKey {
    state(app).notice.unwrap().message
}

fn key(app: &mut App, code: KeyCode) {
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .press(code);
    app.update();
    app.world_mut()
        .resource_mut::<ButtonInput<KeyCode>>()
        .reset_all();
}

#[test]
fn safe_requires_a_released_latch_and_the_key_requires_an_open_letter() {
    let mut app = game(Progress::Searching);
    app.world_mut().resource_mut::<Session>().screen = Screen::Intro;
    key(&mut app, KeyCode::Escape);
    assert_eq!(state(&app).screen, Screen::Intro);
    key(&mut app, KeyCode::Enter);
    assert_eq!(state(&app).screen, Screen::Playing);
    use_target(&mut app, Target::Safe);
    assert_eq!(notice(&app), MessageKey::LatchLocked);
    use_target(&mut app, Target::Door);
    assert_eq!(notice(&app), MessageKey::NeedKey);
    let valid = UiCommand::SubmitCode(Some([1, 9, 5, 4]));
    app.world_mut().resource_mut::<Session>().progress = Progress::LatchReleased;
    dispatch(&mut app, valid);
    assert_eq!(state(&app).progress, Progress::LatchReleased);
    use_target(&mut app, Target::Safe);
    assert_eq!(state(&app).screen, Screen::Safe);
    for input in [None, Some([0; 4])] {
        dispatch(&mut app, UiCommand::SubmitCode(input));
        assert_eq!(notice(&app), MessageKey::IncorrectCode);
        assert_eq!(state(&app).screen, Screen::Safe);
    }
    dispatch(&mut app, valid);
    assert_eq!(state(&app).progress, Progress::SafeOpen);
    dispatch(&mut app, UiCommand::TakeKey);
    assert_eq!(state(&app).progress, Progress::SafeOpen);
    use_target(&mut app, Target::Safe);
    assert_eq!(state(&app).screen, Screen::Inspect(Exhibit::Letter));
    dispatch(&mut app, UiCommand::TakeKey);
    assert_eq!(state(&app).progress, Progress::KeyHeld);
    key(&mut app, KeyCode::Escape);
    use_target(&mut app, Target::Door);
    assert_eq!(state(&app).progress, Progress::KeyHeld);
    key(&mut app, KeyCode::Enter);
    key(&mut app, KeyCode::KeyE);
    assert_eq!(state(&app).progress, Progress::DoorOpen);
    use_target(&mut app, Target::Door);
    assert_eq!(notice(&app), MessageKey::DoorAlreadyOpen);
}

#[test]
fn foyer_switch_controls_only_the_matching_lamps_and_reveals_the_mark() {
    let mut app = game(Progress::FoyerEntered);
    use_target(&mut app, Target::FoyerLight);
    assert!(state(&app).notice.is_none());
    let mut lamps = Vec::new();
    for (kind, intensity) in [
        (LightKind::Chandelier, 320.0),
        (LightKind::FoyerLamp, 230.0),
        (LightKind::FoyerLamp, 190.0),
    ] {
        lamps.push(
            app.world_mut()
                .spawn((
                    SwitchableLight {
                        kind,
                        on: true,
                        intensity,
                    },
                    PointLight {
                        intensity,
                        ..Default::default()
                    },
                ))
                .id(),
        );
    }
    use_target(&mut app, Target::MoonMark);
    assert_eq!(notice(&app), MessageKey::MoonMarkTooBright);
    use_target(&mut app, Target::FoyerLight);
    assert_eq!(notice(&app), MessageKey::FoyerLightOff);
    let levels = |app: &App| {
        lamps
            .iter()
            .map(|&id| app.world().get::<PointLight>(id).unwrap().intensity)
            .collect::<Vec<_>>()
    };
    assert_eq!(levels(&app), [320.0, 0.0, 0.0]);
    use_target(&mut app, Target::MoonMark);
    assert_eq!(state(&app).screen, Screen::Inspect(Exhibit::MoonMark));
    dispatch(&mut app, UiCommand::Close);
    use_target(&mut app, Target::FoyerLight);
    assert_eq!(notice(&app), MessageKey::FoyerLightOn);
    assert_eq!(levels(&app), [320.0, 230.0, 190.0]);
}

#[test]
fn clock_chimes_once_and_lever_errors_require_the_whole_route_again() {
    let mut app = game(Progress::DoorOpen);
    use_target(&mut app, Target::FrontDoor);
    assert_eq!(notice(&app), MessageKey::FrontDoorLocked);
    use_target(&mut app, Target::Lever(Lever::Four));
    assert_eq!(notice(&app), MessageKey::ClockNotSynced);
    assert_eq!(state(&app).progress, Progress::FoyerEntered);
    for _ in 0..10 {
        use_target(&mut app, Target::ClockDial(ClockHand::Hour));
    }
    for _ in 0..7 {
        use_target(&mut app, Target::ClockDial(ClockHand::Minute));
    }
    assert_eq!(notice(&app), MessageKey::ClockSynced);
    use_target(&mut app, Target::ClockDial(ClockHand::Minute));
    assert_eq!(notice(&app), MessageKey::ClockAlreadySynced);
    assert!(state(&app).clock.is_target());
    for lever in [Lever::Four, Lever::One] {
        use_target(&mut app, Target::Lever(lever));
    }
    assert_eq!(notice(&app), MessageKey::LeversReset);
    for lever in [Lever::Four, Lever::Two, Lever::One, Lever::Three] {
        use_target(&mut app, Target::Lever(lever));
        assert!(state(&app).progress.lever_is_down(lever));
    }
    assert_eq!(notice(&app), MessageKey::FrontDoorUnlocked);
    use_target(&mut app, Target::FrontDoor);
    assert_eq!(notice(&app), MessageKey::FrontDoorAlreadyOpen);
}

fn rotate(app: &mut App, mirror: Mirror, steps: usize) {
    for _ in 0..steps {
        use_target(app, Target::SignalMirror(mirror));
    }
}

#[test]
fn the_first_receiver_chimes_in_either_order_and_the_panel_locks_at_two() {
    use Mirror::{A, B, D, E, F};
    for amber_first in [true, false] {
        let mut app = game(Progress::SignalRoom);
        use_target(&mut app, Target::SignalGate);
        assert_eq!(notice(&app), MessageKey::SignalGateLocked);
        rotate(&mut app, D, 1);
        assert_eq!(notice(&app), MessageKey::SignalMirrorTurned);
        let (first, second, sound) = if amber_first {
            (
                [(A, 2), (B, 2)],
                [(E, 2), (F, 1)],
                MessageKey::AmberReceived,
            )
        } else {
            ([(E, 2), (F, 1)], [(A, 2), (B, 2)], MessageKey::BlueReceived)
        };
        for (mirror, steps) in first {
            rotate(&mut app, mirror, steps);
        }
        assert_eq!(notice(&app), sound);
        assert_eq!(state(&app).progress, Progress::SignalRoom);
        for (mirror, steps) in second {
            rotate(&mut app, mirror, steps);
        }
        assert_eq!(notice(&app), MessageKey::RelayPowered);
        assert_eq!(state(&app).progress, Progress::RelayPowered);
        rotate(&mut app, D, 1);
        assert!(state(&app).signal_board.is_aligned());
    }
}

#[test]
fn relay_rejects_a_wrong_call_and_preserves_the_prefix_for_correction() {
    use Signal::{Amber, Blue};
    let mut app = game(Progress::RelayPowered);
    for cmd in [
        UiCommand::Pulse(Blue),
        UiCommand::UndoPulse,
        UiCommand::Transmit,
    ] {
        dispatch(&mut app, cmd);
    }
    assert_eq!(state(&app).call, Default::default());
    assert!(state(&app).notice.is_none());
    use_target(&mut app, Target::SignalGate);
    assert_eq!(state(&app).screen, Screen::Relay);
    for pulse in [Blue, Amber, Amber, Amber, Blue, Blue, Amber, Amber] {
        dispatch(&mut app, UiCommand::Pulse(pulse));
    }
    dispatch(&mut app, UiCommand::Transmit);
    assert_eq!(notice(&app), MessageKey::CallRejected);
    assert_eq!(state(&app).progress, Progress::RelayPowered);
    dispatch(&mut app, UiCommand::UndoPulse);
    dispatch(&mut app, UiCommand::Close);
    use_target(&mut app, Target::SignalGate);
    dispatch(&mut app, UiCommand::Pulse(Blue));
    dispatch(&mut app, UiCommand::Transmit);
    assert_eq!(state(&app).progress, Progress::SignalGateOpen);
    assert_eq!(state(&app).screen, Screen::Playing);
    assert_eq!(state(&app).notice.unwrap().sound, SoundCue::Ferry);
    use_target(&mut app, Target::SignalGate);
    assert_eq!(notice(&app), MessageKey::ObjectiveSignalGate);
    dispatch(&mut app, UiCommand::Restart);
    assert_eq!(state(&app).progress, Progress::Searching);
    assert_eq!(state(&app).call, Default::default());
}

#[test]
fn film_commands_only_work_on_the_corresponding_screen() {
    let mut app = game(Progress::SignalRoom);
    dispatch(&mut app, UiCommand::SkipEnding);
    dispatch(&mut app, UiCommand::ReplayEnding);
    assert_eq!(state(&app).screen, Screen::Playing);
    {
        let mut session = app.world_mut().resource_mut::<Session>();
        session.progress = Progress::Escaped;
        session.screen = Screen::Ending;
    }
    dispatch(&mut app, UiCommand::Pause);
    assert_eq!(state(&app).screen, Screen::Paused);
    dispatch(&mut app, UiCommand::Resume);
    assert_eq!(state(&app).screen, Screen::Ending);
    dispatch(&mut app, UiCommand::SkipEnding);
    assert_eq!(state(&app).screen, Screen::Won);
    dispatch(&mut app, UiCommand::ReplayEnding);
    assert_eq!(state(&app).screen, Screen::Ending);
    assert_eq!(state(&app).notice.unwrap().sound, SoundCue::Win);
}
