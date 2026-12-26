const STORAGE_KEY = 'advait_laser_island_profile_v1';

export const HERO_THEMES = {
  rainbow: {
    id: 'rainbow',
    name: 'Rainbow Parachute',
    unlockType: 'free',
    requirement: 0,
    requirementText: 'Owned from Start',
    parachuteColors: ['#ef4444', '#fde047', '#38bdf8', '#22c55e'],
    blasterColors: ['#ff2e93', '#00f5d4', '#ffbe0b', '#8338ec', '#3a86ff'],
    accentColor: '#ffbe0b',
    previewGradient: 'linear-gradient(135deg, #ef4444, #fde047, #38bdf8, #22c55e)',
  },
  lava: {
    id: 'lava',
    name: 'Lava Theme',
    unlockType: 'points',
    requirement: 200,
    requirementText: '200 Points',
    parachuteColors: ['#ef4444', '#f97316', '#fde047', '#b91c1c'],
    blasterColors: ['#ff4500', '#ff8800', '#ff0054', '#ffd000'],
    accentColor: '#ff5400',
    previewGradient: 'linear-gradient(135deg, #b91c1c, #f97316, #fde047)',
  },
  ice: {
    id: 'ice',
    name: 'Ice / Cyber Theme',
    unlockType: 'points',
    requirement: 350,
    requirementText: '350 Points',
    parachuteColors: ['#06b6d4', '#38bdf8', '#e0f2fe', '#818cf8'],
    blasterColors: ['#00f5d4', '#38bdf8', '#60a5fa', '#c084fc'],
    accentColor: '#00f5d4',
    previewGradient: 'linear-gradient(135deg, #0ea5e9, #00f5d4, #818cf8)',
  },
  gold: {
    id: 'gold',
    name: 'Gold Champion Theme',
    unlockType: 'wins',
    requirement: 5,
    requirementText: '5 BOOYAH! Wins',
    parachuteColors: ['#facc15', '#fde047', '#f59e0b', '#fffbeb'],
    blasterColors: ['#fde047', '#facc15', '#fbbf24', '#ffffff'],
    accentColor: '#fde047',
    previewGradient: 'linear-gradient(135deg, #b45309, #fde047, #fffbeb)',
  },
};

export const SCORE_RULES = {
  botSplatPoints: 10,
  botSplatXp: 20,
  rooftopBonusPoints: 5,
  medkitPoints: 5,
  victoryWins: 1,
  victoryPoints: 100,
  victoryXp: 100,
};

/**
 * Automatic Hero Rank Title based on level.
 */
export function getRankTitle(level) {
  if (level >= 10) return 'BOOYAH! Legend';
  if (level >= 6) return 'Neon Striker';
  if (level >= 3) return 'Island Runner';
  return 'Paint Rookie';
}

export function getXpNeeded(level) {
  return level * 100;
}

export function createProfileManager() {
  const defaultProfile = {
    points: 0,
    xp: 0,
    level: 1,
    wins: 0,
    selectedTheme: 'rainbow',
    unlockedThemes: ['rainbow'],
  };

  let profile = { ...defaultProfile };

  function load() {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        profile = {
          points: Number(parsed.points) || 0,
          xp: Number(parsed.xp) || 0,
          level: Math.max(1, Number(parsed.level) || 1),
          wins: Number(parsed.wins) || 0,
          selectedTheme: HERO_THEMES[parsed.selectedTheme] ? parsed.selectedTheme : 'rainbow',
          unlockedThemes: Array.isArray(parsed.unlockedThemes)
            ? Array.from(new Set(['rainbow', ...parsed.unlockedThemes]))
            : ['rainbow'],
        };
      }
    } catch {
      profile = { ...defaultProfile };
    }
    syncUnlocks();
  }

  function save() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // Ignore storage quota or private browsing errors
    }
  }

  function isThemeRequirementMet(theme) {
    if (theme.unlockType === 'free') return true;
    if (theme.unlockType === 'points') return profile.points >= theme.requirement;
    if (theme.unlockType === 'wins') return profile.wins >= theme.requirement;
    return false;
  }

  function syncUnlocks() {
    const newlyUnlocked = [];
    for (const theme of Object.values(HERO_THEMES)) {
      if (!profile.unlockedThemes.includes(theme.id) && isThemeRequirementMet(theme)) {
        profile.unlockedThemes.push(theme.id);
        newlyUnlocked.push(theme);
      }
    }
    if (!profile.unlockedThemes.includes(profile.selectedTheme)) {
      profile.selectedTheme = 'rainbow';
    }
    save();
    return newlyUnlocked;
  }

  function awardReward({ points = 0, xp = 0, wins = 0 }) {
    profile.points += points;
    profile.xp += xp;
    profile.wins += wins;

    let leveledUp = false;
    while (profile.xp >= getXpNeeded(profile.level)) {
      profile.xp -= getXpNeeded(profile.level);
      profile.level += 1;
      leveledUp = true;
    }

    const newlyUnlocked = syncUnlocks();
    save();
    return { leveledUp, newLevel: profile.level, newlyUnlocked };
  }

  function selectTheme(themeId) {
    if (!HERO_THEMES[themeId]) return false;
    if (!profile.unlockedThemes.includes(themeId)) return false;
    profile.selectedTheme = themeId;
    save();
    return true;
  }

  function getActiveTheme() {
    return HERO_THEMES[profile.selectedTheme] || HERO_THEMES.rainbow;
  }

  function getState() {
    return {
      ...profile,
      rankTitle: getRankTitle(profile.level),
      xpNeeded: getXpNeeded(profile.level),
    };
  }

  load();

  return {
    getState,
    getActiveTheme,
    isThemeRequirementMet,
    awardReward,
    selectTheme,
    themes: Object.values(HERO_THEMES),
  };
}
