use std::time::Duration;

pub const INTERVAL: Duration = Duration::from_secs(2);

#[derive(Default)]
pub struct Reel {
    len: usize,
    index: usize,
    paused: bool,
    elapsed: Duration,
}

impl Reel {
    pub fn new(count: usize) -> Self {
        Self {
            len: count.min(60),
            ..Default::default()
        }
    }

    pub fn current(&self) -> Option<usize> {
        (self.len > 0).then_some(self.index)
    }

    pub fn last(&self) -> bool {
        self.index + 1 >= self.len
    }
    pub fn paused(&self) -> bool {
        self.paused
    }
    pub fn step(&mut self, delta: isize) {
        self.index = self
            .index
            .saturating_add_signed(delta)
            .min(self.len.saturating_sub(1));
        self.elapsed = Duration::ZERO;
    }

    pub fn toggle(&mut self) {
        if self.last() {
            self.index = 0;
            self.paused = false;
        } else {
            self.paused = !self.paused;
        }
        self.elapsed = Duration::ZERO;
    }

    pub fn tick(&mut self, delta: Duration, visible: bool) -> Option<Duration> {
        if self.paused || self.last() || !visible {
            self.elapsed = Duration::ZERO;
            return None;
        }
        self.elapsed = self.elapsed.saturating_add(delta);
        if self.elapsed >= INTERVAL {
            self.step(1);
        }
        (!self.last()).then_some(INTERVAL - self.elapsed)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn bounds() {
        for n in 0..=100 {
            let mut r = Reel::new(n);
            r.step(-1);
            assert_eq!(r.current(), (n > 0).then_some(0));
            r.step(100);
            assert_eq!(r.current(), n.min(60).checked_sub(1));
            assert_eq!(r.tick(INTERVAL, true), None);
            r.toggle();
            assert_eq!(r.current(), (n > 0).then_some(0));
        }
    }

    #[test]
    fn playback() {
        let mut r = Reel::new(3);
        r.toggle();
        r.tick(INTERVAL, true);
        r.toggle();
        r.tick(INTERVAL, false);
        r.tick(INTERVAL / 2, true);
        assert_eq!(r.current(), Some(0));
        r.tick(INTERVAL / 2, true);
        assert_eq!(r.current(), Some(1));
        r.tick(INTERVAL * 5, true);
        assert!(r.last());
        r.step(-1);
        assert_eq!(r.current(), Some(1));
    }
}
