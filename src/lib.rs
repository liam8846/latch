//! Four-seat liar's dice. Only challenge resolution reads all private hands.
#![forbid(unsafe_code)]
#[cfg(target_arch = "wasm32")]
use wasm_bindgen::prelude::*;

#[derive(Clone, Copy, Default)]
struct Bid {
    count: u8,
    face: u8,
    seat: usize,
}

struct Rng(u32);
impl Rng {
    fn next(&mut self) -> u32 {
        let mut x = self.0;
        x ^= x << 13;
        x ^= x >> 17;
        x ^= x << 5;
        self.0 = x;
        x
    }
}

/// One seeded match. Seat zero is human.
#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
pub struct Match {
    rng: Rng,
    mind: Rng,
    hands: [Vec<u8>; 4],
    losses: [u8; 4],
    turn: usize,
    bid: Bid,
    loser: Option<usize>,
    actual: u8,
    round: u8,
}

impl Match {
    fn roll(&mut self) {
        self.round += 1;
        self.bid = Bid::default();
        self.loser = None;
        self.actual = 0;
        for hand in &mut self.hands {
            for die in hand {
                *die = (self.rng.next() % 6 + 1) as u8;
            }
        }
    }
    fn advance(&mut self) {
        loop {
            self.turn = (self.turn + 1) % 4;
            if !self.hands[self.turn].is_empty() {
                break;
            }
        }
    }
    fn total(&self) -> u8 {
        self.hands.iter().map(|h| h.len() as u8).sum()
    }
    fn open(&self) -> bool {
        self.loser.is_none() && self.winner() == -1
    }
}

#[cfg_attr(target_arch = "wasm32", wasm_bindgen)]
impl Match {
    /// Deal five dice each. Identical seeds and actions reproduce a match.
    #[cfg_attr(target_arch = "wasm32", wasm_bindgen(constructor))]
    pub fn new(seed: u32) -> Self {
        let mut game = Self {
            rng: Rng(seed.max(1)),
            mind: Rng((seed ^ 0x94bfc325).max(1)),
            hands: std::array::from_fn(|_| vec![0; 5]),
            losses: [0; 4],
            turn: 0,
            bid: Bid::default(),
            loser: None,
            actual: 0,
            round: 0,
        };
        game.roll();
        game
    }
    /// Restore a live table from five dice per surviving seat in seating order.
    /// Invalid loss markers, eliminated actors and impossible bids return None.
    pub fn table(dice: &[u8], losses: &[u8], turn: usize, count: u8, face: u8) -> Option<Self> {
        let alive = losses.iter().filter(|&&loss| loss < 2).count();
        if !(2..=4).contains(&losses.len())
            || alive < 2
            || dice.len() != alive * 5
            || !dice.iter().all(|d| (1..=6).contains(d))
            || losses.iter().any(|&n| n > 2)
            || turn >= losses.len()
            || losses[turn] == 2
            || usize::from(count) > dice.len()
            || face > 6
            || (count == 0) != (face == 0)
        {
            return None;
        }
        let mut marks = [2; 4];
        marks[..losses.len()].copy_from_slice(losses);
        let mut hands = dice.as_chunks::<5>().0.iter();
        let previous = (1..4)
            .map(|step| (turn + 4 - step) % 4)
            .find(|&i| marks[i] < 2)?;
        Some(Self {
            rng: Rng(1),
            mind: Rng(1),
            hands: std::array::from_fn(|i| {
                if marks[i] < 2 {
                    hands.next().map_or_else(Vec::new, |h| h.to_vec())
                } else {
                    vec![]
                }
            }),
            losses: marks,
            turn,
            bid: Bid {
                count,
                face,
                seat: previous,
            },
            loser: None,
            actual: 0,
            round: 1,
        })
    }
    /// Charge the current seat once when the server's turn timer expires.
    pub fn forfeit(&mut self) -> bool {
        if !self.open() {
            return false;
        }
        self.loser = Some(self.turn);
        self.losses[self.turn] += 1;
        true
    }
    /// Current actor, or challenger during reveal.
    pub fn turn(&self) -> usize {
        self.turn
    }
    /// One-based round number.
    pub fn round(&self) -> u8 {
        self.round
    }
    /// Current quantity, zero before opening.
    pub fn count(&self) -> u8 {
        self.bid.count
    }
    /// Current face, zero before opening.
    pub fn face(&self) -> u8 {
        self.bid.face
    }
    /// Seat that made the last bid. Only meaningful when count is positive.
    pub fn bidder(&self) -> usize {
        self.bid.seat
    }
    /// Losing seat during reveal or -1.
    pub fn loser(&self) -> i32 {
        self.loser.map_or(-1, |s| s as i32)
    }
    /// Total matching dice after challenge.
    pub fn actual(&self) -> u8 {
        self.actual
    }
    /// Show dice as rolled, masking private faces with zero until reveal.
    pub fn dice(&self, seat: usize) -> Vec<u8> {
        self.visible_dice(0, seat)
    }
    /// Return a single seat's public or viewer-private dice.
    pub fn visible_dice(&self, viewer: usize, seat: usize) -> Vec<u8> {
        let Some(h) = self.hands.get(seat) else {
            return vec![];
        };
        if seat == viewer || self.loser.is_some() {
            h.clone()
        } else {
            vec![0; h.len()]
        }
    }
    /// Public loss markers, including the latest reveal.
    pub fn losses(&self, seat: usize) -> u8 {
        self.losses.get(seat).copied().unwrap_or(0)
    }
    /// Winner after settlement, or -1 while at least two players remain.
    pub fn winner(&self) -> i32 {
        let mut alive = (0..4).filter(|&i| self.losses[i] < 2);
        match (alive.next(), alive.next()) {
            (Some(i), None) => i as i32,
            _ => -1,
        }
    }
    /// Raise quantity with any face or keep quantity and raise face.
    pub fn legal(&self, n: u8, f: u8) -> bool {
        self.open() && Self::valid_bid(self.total(), self.count(), self.face(), n, f)
    }
    /// Public bid validation also used by clients without access to private hands.
    pub fn valid_bid(total: u8, count: u8, face: u8, n: u8, f: u8) -> bool {
        (1..=total).contains(&n) && (1..=6).contains(&f) && (n, f) > (count, face)
    }
    /// Commit a valid bid and pass the turn.
    pub fn raise(&mut self, n: u8, f: u8) -> bool {
        if !self.legal(n, f) {
            return false;
        }
        self.bid = Bid {
            count: n,
            face: f,
            seat: self.turn,
        };
        self.advance();
        true
    }
    /// Reveal all hands. Exactly meeting the claim counts as truthful.
    pub fn challenge(&mut self) -> bool {
        if !self.open() || self.count() == 0 {
            return false;
        }
        self.actual = self
            .hands
            .iter()
            .flatten()
            .filter(|&&d| d == self.face())
            .count() as u8;
        let lost = if self.actual >= self.count() {
            self.turn
        } else {
            self.bidder()
        };
        self.losses[lost] += 1;
        self.loser = Some(lost);
        true
    }
    /// Keep five dice until the second loss. Preserve revealed dice until now.
    pub fn deal(&mut self) -> bool {
        let Some(i) = self.loser else { return false };
        if self.winner() != -1 {
            return false;
        }
        if self.losses[i] == 2 {
            self.hands[i].clear();
        }
        self.turn = i;
        if self.hands[i].is_empty() {
            self.advance()
        }
        self.roll();
        true
    }
    /// Resolve one bot action using only its own dice and public data.
    pub fn bot(&mut self) -> bool {
        if !self.open() || self.turn == 0 {
            return false;
        }
        let (n, f) = choose(
            &self.hands[self.turn],
            self.total(),
            self.bid,
            self.turn,
            &mut self.mind,
        );
        if n == 0 {
            self.challenge()
        } else {
            self.raise(n, f)
        }
    }
}

// Binomial tail for unknown dice with no wild faces.
fn odds(unknown: u8, need: u8) -> f64 {
    if need == 0 {
        return 1.0;
    }
    let mut p = (5.0_f64 / 6.0).powi(unknown.into());
    let mut sum = 0.0;
    for k in 0..=unknown {
        if k >= need {
            sum += p
        }
        p *= f64::from(unknown - k) / (5.0 * f64::from(k + 1));
    }
    sum
}
fn choose(hand: &[u8], total: u8, bid: Bid, seat: usize, rng: &mut Rng) -> (u8, u8) {
    let unknown = total - hand.len() as u8;
    let chance = |n: u8, f: u8| {
        odds(
            unknown,
            n.saturating_sub(hand.iter().filter(|&&d| d == f).count() as u8),
        )
    };
    let mut noise = || f64::from(rng.next()) / f64::from(u32::MAX);
    let risk = [0., 0.20, 0.38, 0.29][seat];
    let belief = chance(bid.count, bid.face);
    if bid.count > 0 && belief < risk + noise() * 0.23 {
        return (0, 0);
    }
    let mut best = (0, 0);
    let mut value = -1.0;
    for n in bid.count.max(1)..=total.min(bid.count.max(1) + 3) {
        for f in 1..=6 {
            if (n, f) <= (bid.count, bid.face) {
                continue;
            }
            let v = chance(n, f) + noise() * 0.27 + 0.09 * f64::from(n - bid.count);
            if v > value {
                best = (n, f);
                value = v
            }
        }
    }
    if bid.count > 0 && value < 0.36 && belief < 0.8 && noise() < 0.8 {
        (0, 0)
    } else {
        best
    }
}

#[cfg(test)]
mod tests;
