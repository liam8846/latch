#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Cell(pub i8, pub i8);

pub const COLUMNS: i8 = 7;
pub const ROWS: i8 = 6;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mirror {
    A,
    B,
    C,
    D,
    E,
    F,
    G,
}

impl Mirror {
    pub const ALL: [Self; 7] = [
        Self::A,
        Self::B,
        Self::C,
        Self::D,
        Self::E,
        Self::F,
        Self::G,
    ];

    /// 回傳面板格座標，從左上角的 (0, 0) 起向右、向下計數。
    pub const fn cell(self) -> Cell {
        match self {
            Self::A => Cell(2, 1),
            Self::B => Cell(2, 3),
            Self::C => Cell(3, 3),
            Self::D => Cell(5, 3),
            Self::E => Cell(6, 3),
            Self::F => Cell(5, 4),
            Self::G => Cell(6, 5),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub enum Orientation {
    #[default]
    Clear,
    Slash,
    Backslash,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Signal {
    Amber,
    Blue,
}

impl Signal {
    pub const ALL: [Self; 2] = [Self::Amber, Self::Blue];

    /// 回傳左側發射燈的位置，位於網格外一格。
    pub const fn source(self) -> Cell {
        match self {
            Self::Amber => Cell(-1, 1),
            Self::Blue => Cell(-1, 4),
        }
    }

    /// 回傳接收窗的位置，位於網格外一格。
    pub const fn receiver(self) -> Cell {
        match self {
            Self::Amber => Cell(5, -1),
            Self::Blue => Cell(6, ROWS),
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct SignalBoard {
    orientations: [Orientation; Mirror::ALL.len()],
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Transmission {
    pulses: [Option<Signal>; 8],
}

impl Transmission {
    /// 依序記錄四站的雙燈信號。滿八拍後忽略額外輸入。
    pub fn push(&mut self, signal: Signal) {
        if let Some(slot) = self.pulses.iter_mut().find(|slot| slot.is_none()) {
            *slot = Some(signal);
        }
    }

    /// 撤回最近一拍，空白時保持原狀。
    pub fn undo(&mut self) {
        if let Some(slot) = self.pulses.iter_mut().rev().find(|slot| slot.is_some()) {
            *slot = None;
        }
    }

    /// 依序讀取每一拍，空格代表尚未輸入。
    pub fn pulses(&self) -> &[Option<Signal>; 8] {
        &self.pulses
    }

    /// 依回程站序 IV、II、I、III 比對信尾的燈號，整段送出才判定。
    pub fn matches_return(self) -> bool {
        use Signal::{Amber, Blue};
        self.pulses == [Blue, Amber, Amber, Amber, Blue, Blue, Amber, Blue].map(Some)
    }
}

pub struct Route {
    pub points: Vec<Cell>,
    pub received: bool,
}

impl SignalBoard {
    /// 回傳指定鏡片的檔位。
    pub fn orientation(self, mirror: Mirror) -> Orientation {
        self.orientations[mirror as usize]
    }

    /// 將指定鏡片在直通、正斜線、反斜線三個檔位間循環。
    pub fn turn(&mut self, mirror: Mirror) {
        let slot = &mut self.orientations[mirror as usize];
        *slot = match *slot {
            Orientation::Clear => Orientation::Slash,
            Orientation::Slash => Orientation::Backslash,
            Orientation::Backslash => Orientation::Clear,
        };
    }

    /// 從發射燈沿格線追蹤光路，記錄轉折與離開網格的位置。
    pub fn trace(self, signal: Signal) -> Route {
        let source = signal.source();
        let mut points = vec![source];
        let (mut x, mut y) = (source.0 + 1, source.1);
        let (mut dx, mut dy) = (1, 0);
        for _ in 0..(i16::from(COLUMNS) * i16::from(ROWS) * 4 + 1) {
            if !(0..COLUMNS).contains(&x) || !(0..ROWS).contains(&y) {
                let end = Cell(x, y);
                points.push(end);
                return Route {
                    points,
                    received: end == signal.receiver(),
                };
            }
            if let Some(mirror) = Mirror::ALL
                .into_iter()
                .find(|mirror| mirror.cell() == Cell(x, y))
            {
                match self.orientation(mirror) {
                    Orientation::Clear => {}
                    Orientation::Slash => {
                        points.push(Cell(x, y));
                        (dx, dy) = (-dy, -dx);
                    }
                    Orientation::Backslash => {
                        points.push(Cell(x, y));
                        (dx, dy) = (dy, dx);
                    }
                }
            }
            x += dx;
            y += dy;
        }
        Route {
            points,
            received: false,
        }
    }

    /// 判定兩束光是否在同一組鏡片檔位下抵達各自的接收窗。
    pub fn is_aligned(self) -> bool {
        Signal::ALL
            .into_iter()
            .all(|signal| self.trace(signal).received)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_beams_travel_straight_and_each_mirror_cycles() {
        let mut board = SignalBoard::default();
        for signal in Signal::ALL {
            let route = board.trace(signal);
            assert_eq!(
                route.points,
                [signal.source(), Cell(COLUMNS, signal.source().1)]
            );
            assert!(!route.received);
        }
        for mirror in Mirror::ALL {
            for expected in [
                Orientation::Slash,
                Orientation::Backslash,
                Orientation::Clear,
            ] {
                board.turn(mirror);
                assert_eq!(board.orientation(mirror), expected);
            }
        }
        assert_eq!(board, SignalBoard::default());
    }

    #[test]
    fn only_one_complete_call_works_and_corrections_preserve_prefix() {
        let mut accepted = 0;
        for bits in 0..256 {
            let mut call = Transmission::default();
            call.undo();
            for bit in 0..8 {
                assert!(!call.matches_return());
                let prefix = call;
                let pulse = if bits & (1 << bit) == 0 {
                    Signal::Amber
                } else {
                    Signal::Blue
                };
                call.push(pulse);
                call.undo();
                assert_eq!(call, prefix);
                call.push(pulse);
            }
            let full = call;
            call.push(Signal::Blue);
            assert_eq!(call, full);
            accepted += usize::from(call.matches_return());
        }
        assert_eq!(accepted, 1);
    }

    #[test]
    fn two_receivers_share_exactly_one_solution() {
        use Orientation::{Backslash, Clear, Slash};
        let choices = [Clear, Slash, Backslash];
        let mut received = [0; 3];
        for mut code in 0..3_usize.pow(Mirror::ALL.len() as u32) {
            let board = SignalBoard {
                orientations: Mirror::ALL.map(|_| {
                    let choice = choices[code % 3];
                    code /= 3;
                    choice
                }),
            };
            let [amber, blue] = Signal::ALL.map(|signal| board.trace(signal).received);
            received[0] += usize::from(amber);
            received[1] += usize::from(blue);
            if amber && blue {
                received[2] += 1;
                assert_eq!(
                    board.orientations,
                    [Backslash, Backslash, Clear, Slash, Backslash, Slash, Clear]
                );
            }
        }
        assert_eq!(received, [27, 27, 1]);
    }
}
