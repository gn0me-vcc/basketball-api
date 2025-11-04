// NBA API Backend Proxy Server
const express = require('express');
const cors = require('cors');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json());

const NBA_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
  'Referer': 'https://www.nba.com/',
  'Origin': 'https://www.nba.com',
  'Accept': 'application/json',
  'Accept-Language': 'en-US,en;q=0.9',
};

async function getPlayerIdByName(playerName) {
  try {
    const url = 'https://stats.nba.com/stats/commonallplayers';
    const params = {
      LeagueID: '00',
      Season: '2024-25',
      IsOnlyCurrentSeason: '1'
    };
    
    const response = await axios.get(url, {
      headers: NBA_HEADERS,
      params: params
    });

    const players = response.data.resultSets[0].rowSet;
    const headers = response.data.resultSets[0].headers;
    
    const playerNameIndex = headers.indexOf('DISPLAY_FIRST_LAST');
    const playerIdIndex = headers.indexOf('PERSON_ID');

    const player = players.find(p => 
      p[playerNameIndex].toLowerCase() === playerName.toLowerCase()
    );

    return player ? player[playerIdIndex] : null;
  } catch (error) {
    console.error('Error fetching player ID:', error.message);
    return null;
  }
}

async function getTeamIdByName(teamName) {
  const teamMap = {
    'Atlanta Hawks': 1610612737,
    'Boston Celtics': 1610612738,
    'Brooklyn Nets': 1610612751,
    'Charlotte Hornets': 1610612766,
    'Chicago Bulls': 1610612741,
    'Cleveland Cavaliers': 1610612739,
    'Dallas Mavericks': 1610612742,
    'Denver Nuggets': 1610612743,
    'Detroit Pistons': 1610612765,
    'Golden State Warriors': 1610612744,
    'Houston Rockets': 1610612745,
    'Indiana Pacers': 1610612754,
    'LA Clippers': 1610612746,
    'Los Angeles Lakers': 1610612747,
    'Memphis Grizzlies': 1610612763,
    'Miami Heat': 1610612748,
    'Milwaukee Bucks': 1610612749,
    'Minnesota Timberwolves': 1610612750,
    'New Orleans Pelicans': 1610612740,
    'New York Knicks': 1610612752,
    'Oklahoma City Thunder': 1610612760,
    'Orlando Magic': 1610612753,
    'Philadelphia 76ers': 1610612755,
    'Phoenix Suns': 1610612756,
    'Portland Trail Blazers': 1610612757,
    'Sacramento Kings': 1610612758,
    'San Antonio Spurs': 1610612759,
    'Toronto Raptors': 1610612761,
    'Utah Jazz': 1610612762,
    'Washington Wizards': 1610612764
  };
  
  return teamMap[teamName] || null;
}

app.get('/api/player/recent-stats', async (req, res) => {
  try {
    const { playerName, lastNGames = 5 } = req.query;

    if (!playerName) {
      return res.status(400).json({ error: 'Player name is required' });
    }

    const playerId = await getPlayerIdByName(playerName);
    if (!playerId) {
      return res.status(404).json({ error: 'Player not found' });
    }

    const url = 'https://stats.nba.com/stats/playergamelog';
    const params = {
      PlayerID: playerId,
      Season: '2024-25',
      SeasonType: 'Regular Season',
      LeagueID: '00'
    };

    const response = await axios.get(url, {
      headers: NBA_HEADERS,
      params: params
    });

    const games = response.data.resultSets[0].rowSet;
    const headers = response.data.resultSets[0].headers;
    
    const recentGames = games.slice(0, parseInt(lastNGames));
    
    const ptsIndex = headers.indexOf('PTS');
    const rebIndex = headers.indexOf('REB');
    const astIndex = headers.indexOf('AST');
    
    let totalPts = 0, totalReb = 0, totalAst = 0;
    
    recentGames.forEach(game => {
      totalPts += game[ptsIndex] || 0;
      totalReb += game[rebIndex] || 0;
      totalAst += game[astIndex] || 0;
    });
    
    const avgPts = totalPts / recentGames.length;
    const avgReb = totalReb / recentGames.length;
    const avgAst = totalAst / recentGames.length;

    res.json({
      playerId,
      playerName,
      gamesAnalyzed: recentGames.length,
      recentAverages: {
        points: parseFloat(avgPts.toFixed(1)),
        rebounds: parseFloat(avgReb.toFixed(1)),
        assists: parseFloat(avgAst.toFixed(1))
      },
      games: recentGames.map(game => ({
        date: game[headers.indexOf('GAME_DATE')],
        opponent: game[headers.indexOf('MATCHUP')],
        points: game[ptsIndex],
        rebounds: game[rebIndex],
        assists: game[astIndex]
      }))
    });

  } catch (error) {
    console.error('Error fetching recent stats:', error.message);
    res.status(500).json({ 
      error: 'Failed to fetch player stats',
      details: error.message 
    });
  }
});

app.get('/api/team/schedule', async (req, res) => {
  try {
    const { teamName } = req.query;

    if (!teamName) {
      return res.status(400).json({ error: 'Team name is required' });
    }

    const teamId = await getTeamIdByName(teamName);
    if (!teamId) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const url = 'https://stats.nba.com/stats/teamgamelog';
    const params = {
      TeamID: teamId,
      Season: '2024-25',
      SeasonType: 'Regular Season',
      LeagueID: '00'
    };

    const response = await axios.get(url, {
      headers: NBA_HEADERS,
      params: params
    });

    const games = response.data.resultSets[0].rowSet;
    const headers = response.data.resultSets[0].headers;
    
    if (games.length === 0) {
      return res.json({ restDays: 1 });
    }

    const lastGame = games[0];
    const gameDateIndex = headers.indexOf('GAME_DATE');
    const lastGameDate = new Date(lastGame[gameDateIndex]);
    const today = new Date();
    
    const diffTime = Math.abs(today - lastGameDate);
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    
    let restDays = diffDays - 1;
    if (restDays < 0) restDays = 0;
    if (restDays > 3) restDays = 3;

    res.json({
      teamId,
      teamName,
      lastGameDate: lastGameDate.toISOString().split('T')[0],
      restDays,
      recentGames: games.slice(0, 5).map(game => ({
        date: game[gameDateIndex],
        opponent: game[headers.indexOf('MATCHUP')],
        result: game[headers.indexOf('WL')]
      }))
    });

  } catch (error) {
    console.error('Error fetching team schedule:', error.message);
    res.status(500).json({ 
      error: 'Failed to fetch team schedule',
      details: error.message 
    });
  }
});

app.get('/api/team/defense', async (req, res) => {
  try {
    const { teamName, lastNGames = 10 } = req.query;

    if (!teamName) {
      return res.status(400).json({ error: 'Team name is required' });
    }

    const teamId = await getTeamIdByName(teamName);
    if (!teamId) {
      return res.status(404).json({ error: 'Team not found' });
    }

    const url = 'https://stats.nba.com/stats/teamdashboardbygeneralsplits';
    const params = {
      TeamID: teamId,
      Season: '2024-25',
      SeasonType: 'Regular Season',
      MeasureType: 'Opponent',
      LastNGames: lastNGames,
      PerMode: 'PerGame'
    };

    const response = await axios.get(url, {
      headers: NBA_HEADERS,
      params: params
    });

    const data = response.data.resultSets[0].rowSet[0];
    const headers = response.data.resultSets[0].headers;
    
    const oppPtsIndex = headers.indexOf('OPP_PTS');
    const defRatingIndex = headers.indexOf('DEF_RATING');
    
    const oppPtsAllowed = data[oppPtsIndex];
    const defRating = data[defRatingIndex];
    
    let defenseForm;
    if (oppPtsAllowed < 108) {
      defenseForm = 'lockdown';
    } else if (oppPtsAllowed > 118) {
      defenseForm = 'slumping';
    } else {
      defenseForm = 'average';
    }

    res.json({
      teamId,
      teamName,
      gamesAnalyzed: lastNGames,
      defensiveRating: parseFloat(defRating.toFixed(1)),
      pointsAllowed: parseFloat(oppPtsAllowed.toFixed(1)),
      defenseForm
    });

  } catch (error) {
    console.error('Error fetching team defense:', error.message);
    res.status(500).json({ 
      error: 'Failed to fetch team defense',
      details: error.message 
    });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'OK', message: 'NBA API Proxy is running' });
});

app.listen(PORT, () => {
  console.log(`NBA API Proxy running on port ${PORT}`);
});

module.exports = app;