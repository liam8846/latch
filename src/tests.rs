use super::*;
#[test]
fn duel_views_and_settlement() {
    let dice = [1, 2, 3, 4, 5, 6, 6, 4, 2, 1];
    let mut m = Match::table(&dice, &[0, 1], 1, 0, 0).unwrap();
    assert_eq!(m.visible_dice(1, 0), [0; 5]);
    assert_eq!(m.visible_dice(0, 1), [0; 5]);
    assert_eq!(m.visible_dice(1, 1), dice[5..]);
    assert!(!m.raise(11, 1) && m.raise(2, 6));
    assert_eq!(m.turn(), 0);
    assert!(m.challenge());
    assert_eq!(m.loser(), 0);
    assert_eq!(m.visible_dice(1, 0), dice[..5]);
    let mut m = Match::table(&dice, &[1, 1], 0, 3, 6).unwrap();
    assert!(m.challenge());
    assert_eq!(m.winner(), 0);
    let mut m = Match::table(&dice, &[1, 1], 1, 0, 0).unwrap();
    assert!(m.forfeit() && !m.forfeit());
    assert_eq!(m.winner(), 0);
    assert!(Match::table(&[0; 10], &[0, 0], 0, 0, 0).is_none());
}
#[test]
fn bids_and_privacy() {
    let mut m = Match::new(42);
    assert!(!m.bot() && !m.challenge() && !m.deal());
    assert_eq!(m.dice(1), [0; 5]);
    assert!(!m.raise(0, 1) && !m.raise(21, 2) && !m.raise(1, 7));
    assert!(m.raise(2, 3));
    assert!(!m.raise(2, 3) && !m.raise(1, 6));
    assert!(m.raise(2, 4) && m.raise(3, 1) && m.raise(20, 6));
    assert!(m.challenge() && !m.challenge() && !m.raise(20, 6));
    assert_eq!(m.loser(), 3);
    assert!(!m.dice(1).contains(&0));
    assert!(m.deal());
    assert_eq!(m.turn(), 3);
    assert_eq!(m.dice(3).len(), 5);
    assert_eq!(m.losses(3), 1);
    assert_eq!(m.total(), 20);
}
#[test]
fn exact_count_and_elimination() {
    let mut m = Match::new(1);
    m.hands = [vec![1; 5], vec![3, 2, 2, 2, 2], vec![], vec![3, 4, 4, 4, 4]];
    m.losses = [1, 1, 2, 0];
    assert!(m.raise(2, 3) && m.challenge());
    assert_eq!(m.loser(), 1);
    assert_eq!(m.actual(), 2);
    assert_eq!(m.dice(1).len(), 5);
    assert!(m.deal());
    assert_eq!(m.turn(), 3);
    assert_eq!(m.total(), 10);
    assert!(m.raise(1, m.hands[3][0]) && m.challenge());
    assert_eq!(m.winner(), 3);
    assert!(!m.deal());
}
#[test]
fn reproducible_complete_games() {
    for seed in 1..=250 {
        let mut a = Match::new(seed);
        let mut b = Match::new(seed);
        for _ in 0..2500 {
            for m in [&mut a, &mut b] {
                if m.loser.is_some() {
                    assert!(m.deal())
                } else if m.turn() != 0 {
                    assert!(m.bot())
                } else if m.count() == 0 {
                    assert!(m.raise(1, m.hands[0][0]))
                } else {
                    assert!(m.challenge())
                }
            }
            assert_eq!(
                (a.turn, a.count(), a.face(), a.loser),
                (b.turn, b.count(), b.face(), b.loser)
            );
            assert_eq!(a.hands, b.hands);
            if a.winner() != -1 {
                break;
            }
        }
        assert!(a.winner() >= 0);
    }
}

#[test]
fn clockwise_after_elimination() {
    let mut m = Match::table(&[2; 15], &[0, 2, 1, 0], 0, 0, 0).unwrap();
    assert!(m.raise(15, 3));
    assert_eq!(m.turn(), 2);
    assert!(m.challenge());
    assert_eq!(m.loser(), 0);
    let mut m = Match::table(&[1; 10], &[2, 1, 2, 0], 3, 1, 2).unwrap();
    assert_eq!(m.bidder(), 1);
    assert!(m.challenge());
    assert_eq!(m.winner(), 3);
    assert!(Match::table(&[3; 10], &[0, 2, 1], 1, 0, 0).is_none());
    assert!(Match::table(&[3; 15], &[0, 2, 1], 0, 0, 0).is_none());
}
