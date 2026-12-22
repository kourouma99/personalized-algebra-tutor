/*
  sampleScenarios.js — fake "AI output", hardcoded for now.

  Later an AI backend will generate this wording. The AI only writes WORDS:
  story text, variable labels, units. It never chooses the numbers.
  The numbers always come from the concept's generateParams() (code).

  That's why the story text uses placeholders like {m} and {b} instead of
  real numbers: views/scenario.js fills them in from state.params.

  Organized by concept id, then interest id, so other concepts can add their
  own scenarios here later (e.g. "constant-velocity").
  Interest ids must match data/interests.js.

  Linear questions use {qx}: the guided flow (flows/linearFlow.js) picks that x in
  code, so the answer is never already in the student's table. Falling (decrease)
  linear stories also have a reverseQuestion with {target} ("when will it reach …?"),
  which the flow asks instead; the target is also picked in code.

  Quadratic scenarios have a guidedStory for the guided flow: it leaves out "back at
  the start after 2h", which the student finds from symmetry. returnQuestion and
  reverseQuestion ({target}) are the Solve questions; the flow picks which and the target.

  Exponent Rules has one story per rule (product, quotient, power) for each interest, with
  {base}, {m} and {n}. Each also has a `contrast` story: two SEPARATE amounts added
  (e.g. two different clips), which the flow compares with one process multiplied twice.
*/

export const sampleScenarios = {
  "linear-equation": {
    sports: {
      increase: {
        title: "Season Scoring",
        story: "Your team starts the season with \\({b}\\) bonus {b:point|points}. Every game, you score \\({absM}\\) more {absM:point|points}. After \\(x\\) games, your total is \\(y\\) points.",
        question: "How many points will your team have after {qx} games?",
        labels: { x: "Games played", y: "Total points" },
        units: { x: "games", y: "points" },
      },
      decrease: {
        title: "Practice Balls",
        story: "Your team begins the season with \\({b}\\) practice {b:ball|balls}. Every game, \\({absM}\\) {absM:ball|balls} {absM:gets|get} lost or worn out. After \\(x\\) games, you have \\(y\\) balls left.",
        question: "How many balls will be left after {qx} games?",
        reverseQuestion: "After how many games will there be {target} {target:ball|balls} left?",
        labels: { x: "Games played", y: "Balls left" },
        units: { x: "games", y: "balls" },
      },
    },
    music: {
      increase: {
        title: "Growing Playlist",
        story: "Your playlist already has \\({b}\\) {b:song|songs}. Every week, you add \\({absM}\\) new {absM:song|songs}. After \\(x\\) weeks, it has \\(y\\) songs.",
        question: "How many songs will be in your playlist after {qx} weeks?",
        labels: { x: "Weeks", y: "Songs in playlist" },
        units: { x: "weeks", y: "songs" },
      },
      decrease: {
        title: "Studio Time",
        story: "You booked \\({b}\\) {b:hour|hours} of studio time. Each day of recording uses \\({absM}\\) {absM:hour|hours}. After \\(x\\) days, you have \\(y\\) hours left.",
        question: "How many hours will be left after {qx} days?",
        reverseQuestion: "After how many days of recording will {target} {target:hour|hours} be left?",
        labels: { x: "Days recording", y: "Hours left" },
        units: { x: "days", y: "hours" },
      },
    },
    gaming: {
      increase: {
        title: "Coin Collector",
        story: "You start a level with \\({b}\\) {b:coin|coins} and earn \\({absM}\\) {absM:coin|coins} every minute. After \\(x\\) minutes, you have \\(y\\) coins.",
        question: "How many coins will you have after {qx} minutes?",
        labels: { x: "Minutes played", y: "Coins" },
        units: { x: "minutes", y: "coins" },
      },
      decrease: {
        title: "Health Bar",
        story: "Your character starts with \\({b}\\) health {b:point|points} and loses \\({absM}\\) every minute in the storm. After \\(x\\) minutes, \\(y\\) health points are left.",
        question: "How much health will be left after {qx} minutes?",
        reverseQuestion: "After how many minutes will {target} health {target:point|points} be left?",
        labels: { x: "Minutes in storm", y: "Health left" },
        units: { x: "minutes", y: "health points" },
      },
    },
    animals: {
      increase: {
        title: "Shelter Adoptions",
        story: "An animal shelter has already found homes for \\({b}\\) {b:animal|animals}. Each week, \\({absM}\\) more {absM:is|are} adopted. After \\(x\\) weeks, \\(y\\) animals have homes.",
        question: "How many animals will have homes after {qx} weeks?",
        labels: { x: "Weeks", y: "Animals adopted" },
        units: { x: "weeks", y: "animals" },
      },
      decrease: {
        title: "Bird Feeder",
        story: "A bird feeder holds \\({b}\\) {b:ounce|ounces} of seed. Birds eat \\({absM}\\) {absM:ounce|ounces} each day. After \\(x\\) days, \\(y\\) ounces are left.",
        question: "How much seed will be left after {qx} days?",
        reverseQuestion: "After how many days will {target} {target:ounce|ounces} of seed be left?",
        labels: { x: "Days", y: "Ounces of seed left" },
        units: { x: "days", y: "ounces" },
      },
    },
  },

  "exponential": {
    gaming: {
      increase: {
        title: "Viral Clip",
        story: "Your gaming clip has \\({a}\\) views on the day you post it. Each day, the number of views is multiplied by \\({b}\\). After \\(x\\) days, it has \\(y\\) views.",
        question: "How many views will the clip have after {qx} days?",
        labels: { x: "Days since posting", y: "Views" },
        units: { x: "days", y: "views" },
      },
      decrease: {
        title: "Fading Shield",
        story: "Your character's shield starts at \\({a}\\) points. Every minute in the storm, the shield loses half its strength. After \\(x\\) minutes, \\(y\\) shield points are left.",
        question: "How many shield points will be left after {qx} minutes?",
        labels: { x: "Minutes in storm", y: "Shield points" },
        units: { x: "minutes", y: "points" },
      },
    },

    music: {
      increase: {
        title: "The Weekly Song Streams",
        story: "Your new song gets \\({a}\\) streams in its release week. Each week after that, the number of streams is multiplied by \\({b}\\). After \\(x\\) weeks, the song gets \\(y\\) streams that week.",
        question: "How many streams will the song get {qx} weeks after release?",
        labels: { x: "Weeks since release", y: "Streams that week" },
        units: { x: "weeks", y: "streams" },
      },
      decrease: {
        title: "Selling Out",
        story: "Your concert has \\({a}\\) tickets left when sales open. Each day, half of the remaining tickets sell. After \\(x\\) days, \\(y\\) tickets are left.",
        question: "How many tickets will be left after {qx} days?",
        labels: { x: "Days since sales opened", y: "Tickets left" },
        units: { x: "days", y: "tickets" },
      },
    },

    sports: {
      increase: {
        title: "Highlight Reel",
        story: "Your game-winning shot gets \\({a}\\) views on the first day. Each day after that, the views are multiplied by \\({b}\\). After \\(x\\) days, it gets \\(y\\) views that day.",
        question: "How many views will it get {qx} days after posting?",
        labels: { x: "Days since posting", y: "Views that day" },
        units: { x: "days", y: "views" },
      },
      decrease: {
        title: "Tournament Bracket",
        story: "A tournament starts with \\({a}\\) teams. After each round, half of the teams are eliminated. After \\(x\\) rounds, \\(y\\) teams are left.",
        question: "How many teams will be left after {qx} rounds?",
        labels: { x: "Rounds played", y: "Teams left" },
        units: { x: "rounds", y: "teams" },
      },
    },

    animals: {
      increase: {
        title: "Rabbit Population",
        story: "A field has \\({a}\\) rabbits this year. Each year, the population is multiplied by \\({b}\\). After \\(x\\) years, there are \\(y\\) rabbits.",
        question: "How many rabbits will there be after {qx} years?",
        labels: { x: "Years", y: "Rabbits" },
        units: { x: "years", y: "rabbits" },
      },
      decrease: {
        title: "Pet Medicine",
        story: "A vet gives a dog \\({a}\\) milligrams of medicine. Every 6 hours, half of it leaves the dog's body. After \\(x\\) six-hour periods, \\(y\\) milligrams are left.",
        question: "How much medicine is left after {qx} periods?",
        labels: { x: "Six-hour periods", y: "Medicine left (mg)" },
        units: { x: "periods", y: "milligrams" },
      },
    },

  },

  "quadratic": {
    sports: {
      max: {
        title: "The Big Punt",
        story: "A football is punted from \\({yStart}\\) {yStart:foot|feet} off the ground. It reaches its highest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds, and is back at \\({yStart}\\) {yStart:foot|feet} after \\({xEnd}\\) seconds. After \\(x\\) seconds, the ball is \\(y\\) feet high.",
        guidedStory: "A football is punted from \\({yStart}\\) {yStart:foot|feet} off the ground. It reaches its highest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds. After \\(x\\) seconds, the ball is \\(y\\) feet high.",
        returnQuestion: "When is the ball back at the height it was kicked from?",
        reverseQuestion: "After its highest point, when is the ball {target} {target:foot|feet} high?",
        question: "How high is the ball after 1 second?",
        labels: { x: "Seconds since kick", y: "Height (feet)" },
        units: { x: "seconds", y: "feet" },
      },
      min: {
        title: "Halfpipe Run",
        story: "A skater drops in from \\({yStart}\\) {yStart:foot|feet} up a halfpipe. They reach the lowest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds, and are back at \\({yStart}\\) {yStart:foot|feet} after \\({xEnd}\\) seconds. After \\(x\\) seconds, the skater is \\(y\\) feet high.",
        guidedStory: "A skater drops in from \\({yStart}\\) {yStart:foot|feet} up a halfpipe. They reach the lowest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds. After \\(x\\) seconds, the skater is \\(y\\) feet high.",
        returnQuestion: "When is the skater back at the height they dropped in from?",
        reverseQuestion: "After the lowest point, when is the skater {target} {target:foot|feet} high?",
        question: "How high is the skater after 1 second?",
        labels: { x: "Seconds", y: "Height (feet)" },
        units: { x: "seconds", y: "feet" },
      },
    },

    music: {
      max: {
        title: "Encore Cheer",
        story: "During the encore, the crowd's cheer starts at \\({yStart}\\) {yStart:decibel|decibels} above normal, peaks at \\({k}\\) after \\({h}\\) minutes, and fades back to \\({yStart}\\) after \\({xEnd}\\) minutes. After \\(x\\) minutes, it is \\(y\\) decibels above normal.",
        guidedStory: "During the encore, the crowd's cheer starts at \\({yStart}\\) {yStart:decibel|decibels} above normal and peaks at \\({k}\\) after \\({h}\\) minutes. After \\(x\\) minutes, it is \\(y\\) decibels above normal.",
        returnQuestion: "When is the cheer back to where it started?",
        reverseQuestion: "After the peak, when is the cheer {target} {target:decibel|decibels} above normal?",
        question: "How loud is the cheer after 1 minute?",
        labels: { x: "Minutes into encore", y: "Decibels above normal" },
        units: { x: "minutes", y: "decibels" },
      },
      min: {
        title: "The Drop",
        story: "A DJ starts a song at volume \\({yStart}\\), lowers it to \\({k}\\) at second \\({h}\\), then brings it back to \\({yStart}\\) by second \\({xEnd}\\). After \\(x\\) seconds, the volume is \\(y\\).",
        guidedStory: "A DJ starts a song at volume \\({yStart}\\) and lowers it to \\({k}\\) at second \\({h}\\), then brings it back up. After \\(x\\) seconds, the volume is \\(y\\).",
        returnQuestion: "When is the volume back to where it started?",
        reverseQuestion: "After the lowest point, when is the volume {target}?",
        question: "What is the volume after 1 second?",
        labels: { x: "Seconds", y: "Volume" },
        units: { x: "seconds", y: "volume units" },
      },
    },

    gaming: {
      max: {
        title: "Ledge Jump",
        story: "Your character jumps from a ledge \\({yStart}\\) {yStart:block|blocks} high. They reach their highest point, \\({k}\\) {k:block|blocks}, after \\({h}\\) ticks, and land on a matching ledge after \\({xEnd}\\) ticks. After \\(x\\) ticks, the character is \\(y\\) blocks high.",
        guidedStory: "Your character jumps from a ledge \\({yStart}\\) {yStart:block|blocks} high. They reach their highest point, \\({k}\\) {k:block|blocks}, after \\({h}\\) ticks, then come down onto a matching ledge. After \\(x\\) ticks, the character is \\(y\\) blocks high.",
        returnQuestion: "When does the character land on the matching ledge, back at the starting height?",
        reverseQuestion: "After the highest point, when is the character {target} {target:block|blocks} high?",
        question: "How high is the character after 1 tick?",
        labels: { x: "Ticks since jump", y: "Height (blocks)" },
        units: { x: "ticks", y: "blocks" },
      },
      min: {
        title: "Minecart Dip",
        story: "Your minecart starts \\({yStart}\\) {yStart:block|blocks} high, dips to its lowest point, \\({k}\\) {k:block|blocks}, after \\({h}\\) seconds, and climbs back to \\({yStart}\\) blocks after \\({xEnd}\\) seconds. After \\(x\\) seconds, it is \\(y\\) blocks high.",
        guidedStory: "Your minecart starts \\({yStart}\\) {yStart:block|blocks} high and dips to its lowest point, \\({k}\\) {k:block|blocks}, after \\({h}\\) seconds, then climbs back up. After \\(x\\) seconds, it is \\(y\\) blocks high.",
        returnQuestion: "When is the minecart back at its starting height?",
        reverseQuestion: "After the lowest point, when is the minecart {target} {target:block|blocks} high?",
        question: "How high is the minecart after 1 second?",
        labels: { x: "Seconds", y: "Height (blocks)" },
        units: { x: "seconds", y: "blocks" },
      },
    },

    animals: {
      max: {
        title: "Dolphin Leap",
        story: "A dolphin leaps from \\({yStart}\\) {yStart:foot|feet} above the water line. It reaches its highest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) tenths of a second, and is back at \\({yStart}\\) {yStart:foot|feet} after \\({xEnd}\\). After \\(x\\) tenths of a second, it is \\(y\\) feet high.",
        guidedStory: "A dolphin leaps from \\({yStart}\\) {yStart:foot|feet} above the water line. It reaches its highest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) tenths of a second. After \\(x\\) tenths of a second, it is \\(y\\) feet high.",
        returnQuestion: "When is the dolphin back at its starting height?",
        reverseQuestion: "After its highest point, when is the dolphin {target} {target:foot|feet} high?",
        question: "How high is the dolphin after 1 tenth of a second?",
        labels: { x: "Tenths of a second", y: "Height (feet)" },
        units: { x: "tenths of a second", y: "feet" },
      },
      min: {
        title: "Pelican Dive",
        story: "A pelican flies \\({yStart}\\) {yStart:foot|feet} above the water, swoops down to its lowest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds, and climbs back to \\({yStart}\\) feet after \\({xEnd}\\) seconds. After \\(x\\) seconds, it is \\(y\\) feet high.",
        guidedStory: "A pelican flies \\({yStart}\\) {yStart:foot|feet} above the water and swoops down to its lowest point, \\({k}\\) {k:foot|feet}, after \\({h}\\) seconds, then climbs back up. After \\(x\\) seconds, it is \\(y\\) feet high.",
        returnQuestion: "When is the pelican back at its starting height?",
        reverseQuestion: "After the lowest point, when is the pelican {target} {target:foot|feet} high?",
        question: "How high is the pelican after 1 second?",
        labels: { x: "Seconds", y: "Height (feet)" },
        units: { x: "seconds", y: "feet" },
      },
    },
  },

  "exponent-rules": {
    sports: {
      product: {
        title: "Ticket Sales",
        story: "Your team's ticket sales multiply by \\({base}\\) every game. They do that for \\({m}\\) games, then for \\({n}\\) more games.",
        contrast: "Two different teams sell tickets: Team A sells \\({base}^{{m}}\\) tickets and Team B sells \\({base}^{{n}}\\) tickets. Together they sell \\({base}^{{m}} + {base}^{{n}}\\) tickets.",
      },
      quotient: {
        title: "Tournament",
        story: "A tournament starts with \\({base}^{{m}}\\) teams. Each round, the number of teams is divided by \\({base}\\). After \\({n}\\) rounds, how many teams are left?",
        contrast: "Two different teams sell tickets: Team A sells \\({base}^{{m}}\\) tickets and Team B sells \\({base}^{{n}}\\) tickets. Together they sell \\({base}^{{m}} + {base}^{{n}}\\) tickets.",
      },
      power: {
        title: "Fan Club Boom",
        story: "A team's fan club multiplies by \\({base}\\) every month for \\({m}\\) months. That \\({m}\\)-month boom happens \\({n}\\) seasons in a row.",
        contrast: "Two different teams sell tickets: Team A sells \\({base}^{{m}}\\) tickets and Team B sells \\({base}^{{n}}\\) tickets. Together they sell \\({base}^{{m}} + {base}^{{n}}\\) tickets.",
      },
    },
    music: {
      product: {
        title: "Fan Club Growth",
        story: "A band's fan club multiplies by \\({base}\\) every month for \\({m}\\) months, then for \\({n}\\) more months.",
        contrast: "Two different songs are streamed: Song A has \\({base}^{{m}}\\) streams and Song B has \\({base}^{{n}}\\) streams. Together they have \\({base}^{{m}} + {base}^{{n}}\\) streams.",
      },
      quotient: {
        title: "Battle of the Bands",
        story: "A battle of the bands starts with \\({base}^{{m}}\\) bands. Each round, the number of bands is divided by \\({base}\\). After \\({n}\\) rounds, how many bands are left?",
        contrast: "Two different songs are streamed: Song A has \\({base}^{{m}}\\) streams and Song B has \\({base}^{{n}}\\) streams. Together they have \\({base}^{{m}} + {base}^{{n}}\\) streams.",
      },
      power: {
        title: "Streaming Burst",
        story: "A song's streams multiply by \\({base}\\) every day for \\({m}\\) days. That \\({m}\\)-day burst happens \\({n}\\) times in a row.",
        contrast: "Two different songs are streamed: Song A has \\({base}^{{m}}\\) streams and Song B has \\({base}^{{n}}\\) streams. Together they have \\({base}^{{m}} + {base}^{{n}}\\) streams.",
      },
    },
    gaming: {
      product: {
        title: "Viral Clip",
        story: "Your clip's views multiply by \\({base}\\) every day. They do that for \\({m}\\) days, then for \\({n}\\) more days.",
        contrast: "Two different clips get views: Clip A has \\({base}^{{m}}\\) views and Clip B has \\({base}^{{n}}\\) views. Together they have \\({base}^{{m}} + {base}^{{n}}\\) views.",
      },
      quotient: {
        title: "Boss Fight",
        story: "A boss starts with \\({base}^{{m}}\\) health points. Each hit divides its health by \\({base}\\). After \\({n}\\) hits, how many health points are left?",
        contrast: "Two different clips get views: Clip A has \\({base}^{{m}}\\) views and Clip B has \\({base}^{{n}}\\) views. Together they have \\({base}^{{m}} + {base}^{{n}}\\) views.",
      },
      power: {
        title: "Power Boost",
        story: "Your character's power multiplies by \\({base}\\) every level for \\({m}\\) levels. That \\({m}\\)-level boost happens \\({n}\\) times in a row.",
        contrast: "Two different clips get views: Clip A has \\({base}^{{m}}\\) views and Clip B has \\({base}^{{n}}\\) views. Together they have \\({base}^{{m}} + {base}^{{n}}\\) views.",
      },
    },
    animals: {
      product: {
        title: "Rabbit Population",
        story: "A rabbit population multiplies by \\({base}\\) every month for \\({m}\\) months, then for \\({n}\\) more months.",
        contrast: "Two different islands have birds: Island A has \\({base}^{{m}}\\) birds and Island B has \\({base}^{{n}}\\) birds. Together they have \\({base}^{{m}} + {base}^{{n}}\\) birds.",
      },
      quotient: {
        title: "Shelter Food",
        story: "A shelter's food storage starts at \\({base}^{{m}}\\) kilograms. Each week, the amount left is divided by \\({base}\\). After \\({n}\\) weeks, how many kilograms are left?",
        contrast: "Two different islands have birds: Island A has \\({base}^{{m}}\\) birds and Island B has \\({base}^{{n}}\\) birds. Together they have \\({base}^{{m}} + {base}^{{n}}\\) birds.",
      },
      power: {
        title: "Insect Boom",
        story: "A swarm of insects multiplies by \\({base}\\) every day for \\({m}\\) days. That \\({m}\\)-day boom happens \\({n}\\) times in a row.",
        contrast: "Two different islands have birds: Island A has \\({base}^{{m}}\\) birds and Island B has \\({base}^{{n}}\\) birds. Together they have \\({base}^{{m}} + {base}^{{n}}\\) birds.",
      },
    },
  },
};

// Returns the scenario for a concept + interest (+ variant, if the scenario has variants)
export function getScenario(conceptId, interestId, variant) {
  const scenario = sampleScenarios[conceptId]?.[interestId];
  if (!scenario) return null;
  return variant && scenario[variant] ? scenario[variant] : scenario;
}

