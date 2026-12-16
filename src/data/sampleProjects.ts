import type { StoryProject } from '../types/stori';

export const GALLERY_COVERS = [
  {
    id: 'glass-meridian',
    label: 'Coastal Observatory',
    url: '/src/assets/images/cover_glass_meridian_1797453758163.jpg',
    caption: 'Literary fiction & coastal drama',
  },
  {
    id: 'midnight-script',
    label: 'Palace Cinema Noir',
    url: '/src/assets/images/cover_midnight_script_1797453758728.jpg',
    caption: 'Neo-noir thriller & feature script',
  },
  {
    id: 'orbital-bible',
    label: 'Astrolabe Monograph',
    url: '/src/assets/images/cover_orbital_bible_1797453758285.jpg',
    caption: 'Speculative worldbuilding & series bible',
  },
] as const;

export function createSampleProjects(): StoryProject[] {
  const now = new Date().toISOString();

  return [
    {
      id: 'proj_glass_meridian',
      title: 'The Glass Meridian',
      premise:
        'A reclusive coastal acoustic architect discovers that a decommissioned cliffside lighthouse observatory is recording faint voices from ships that vanished decades ago—forcing her to confront the brother she left behind on the night the tower closed.',
      genre: 'Literary Mystery & Prestige Drama',
      tone: 'Atmospheric, restrained, deeply emotional',
      primaryFormat: 'manuscript',
      logline:
        'When an estranged sound architect returns to decommission her family’s cliffside glass observatory, she uncovers acoustic recordings that echo the final night her brother disappeared—forcing her to choose between sealing the past or exposing the coastal town’s quiet conspiracy.',
      synopsis:
        'Clara Vance has spent twelve years designing concert halls where nothing is ever heard by accident. Summoned back to North Head to certify the demolition of her late father’s glass-walled weather observatory, she discovers brass-foil cylinders still vibrating with impossibly clear distress calls from 1998.\n\nAs autumn storms close the causeway, Clara teams up with harbor archivist Julian Reyes to trace the hidden acoustic chambers beneath the cliff. What begins as a technical audit turns into a reckoning with the town council—and with the memory of the brother who never made it off the breakwater.',
      themes: ['Memory & Silence', 'Inherited Guilt', 'Truth Under Erosion'],
      outline: [
        {
          id: 'beat_gm_1',
          act: 'Act I',
          title: 'The Quiet Demolition Order',
          summary:
            'Clara arrives at North Head at dawn with her acoustic meters, intending to sign the condemnation survey in forty-eight hours and never look back.',
          stakes: 'If she signs without inspecting the lower vault, the observatory—and its hidden recordings—will be dynamited by Friday.',
        },
        {
          id: 'beat_gm_2',
          act: 'Act I',
          title: 'The Dawn Resonance',
          summary:
            'During low tide, the observatory’s curved glass panels resonate with a distinct voice reading maritime coordinates from the night her brother vanished.',
          stakes: 'Clara realizes the sound is not a ghost—it is a physical playback loop engineered inside the cliff.',
        },
        {
          id: 'beat_gm_3',
          act: 'Act II',
          title: 'The Harbor Ledger',
          summary:
            'Archivist Julian Reyes helps Clara cross-reference the coordinates against altered coast guard logs, revealing an unregistered salvage operation tied to the mayor.',
          stakes: 'Local contractors cut power to the headland road, stranding Clara and Julian as a gale rolls in.',
        },
        {
          id: 'beat_gm_4',
          act: 'Act II',
          title: 'The Sub-Chamber Confession',
          summary:
            'Descending into the tidal cistern beneath the glass house, Clara finds her father’s final copper cylinder—confessing that he silenced the distress relay to protect the town’s port charter.',
          stakes: 'Clara’s faith in her father collapses; she must decide whether truth is worth destroying the only family legacy she has left.',
        },
        {
          id: 'beat_gm_5',
          act: 'Act III',
          title: 'Broadcast Over the Sound',
          summary:
            'Using the observatory’s parabolic glass acoustics during the storm surge, Clara routes the original distress testimony straight into the harbor’s emergency marine band.',
          stakes: 'Every vessel and household on the coast hears the unedited record before the sea claims the cliff edge.',
        },
        {
          id: 'beat_gm_6',
          act: 'Act III',
          title: 'Low Tide at North Head',
          summary:
            'With the inquiry opened and the glass observatory preserved as a public memorial, Clara finally walks the breakwater at sunrise without headphones.',
          stakes: 'She reclaims her voice and reconciles her craft with the place she ran from.',
        },
      ],
      chapters: [
        {
          id: 'ch_gm_1',
          number: 1,
          title: 'The Survey at First Light',
          summary:
            'Clara walks the fog-bound headland to inspect her father’s glass observatory and hears the first impossible resonance in the panes.',
          status: 'approved',
          content: `The road to North Head narrowed to a single ribbon of wet shale where the pines gave up fighting the salt wind. Clara Vance left her rental sedan beside the rusted timber gate and carried her anodized case up the final switchback on foot. Even through wool and Gore-Tex, the Atlantic air found the seams at her wrists.

She had designed symphonic chambers in Zurich, Kyoto, and Montreal—rooms calibrated to a tenth of a decibel so a single cello bow could breathe across two thousand seats. Yet as the glass observatory emerged from the dawn mist, cantilevered over the black basalt ledge like a lantern forgotten by a giant, her pulse fell out of tempo.

Her father had built it in 1984 to measure barometric shear along the channel. Six tall panes of laminated marine glass canted outward at seven degrees, held in blackened steel ribs that still looked freshly oiled despite twelve winters of abandonment. Beside the door hung the county’s yellow demolition tag, corners soft from rain.

Clara unlocked the brass mortise and stepped inside. The room smelled of cold iron, dry cedar, and old paper. A single oak drafting table stood at the center, bolted straight into bedrock. She set her handheld spectrum analyzer beside the brass barometer and switched it on, expecting the flat grey hum of wind against glass.

Instead, the needle spiked cleanly at 340 hertz.

She froze with one hand on the latch. Outside, the surf was low and rhythmic, too muddy to hold a pure tone. Slowly, Clara pressed two fingertips against the seaward pane. The glass was trembling—not rattling in its frame, but vibrating with deliberate cadence, like the throat of someone speaking softly in the next room.

When she placed her bone-conduction transducer against the mullion and slipped on her studio monitors, the fog outside seemed to vanish. Beneath the rush of water came the unmistakable crackle of a brass stylus, followed by a young man’s voice she had not heard in twenty-eight years, calmly reading a bearing into the dark.`,
        },
      ],
      scenes: [
        {
          id: 'sc_gm_1',
          sceneNumber: 1,
          heading: 'EXT. NORTH HEAD CLIFFSIDE - DAWN',
          location: 'North Head Cliffside',
          timeOfDay: 'DAWN',
          summary: 'Clara approaches the cantilevered glass observatory through coastal fog.',
          estimatedPages: 1.5,
          status: 'approved',
          blocks: [
            { id: 'b1', type: 'slugline', text: 'EXT. NORTH HEAD CLIFFSIDE - DAWN' },
            {
              id: 'b2',
              type: 'action',
              text: 'Sea fog curls over dark coastal heather. Perched impossibly on the granite rim stands THE GLASS OBSERVATORY — a sleek steel-and-glass box glowing faintly with warm amber dawn light.',
            },
            {
              id: 'b3',
              type: 'action',
              text: 'CLARA VANCE (42), sharp-eyed, coat collar turned up against the salt spray, climbs the wet stone path carrying a brushed-aluminum acoustic case.',
            },
            {
              id: 'b4',
              type: 'action',
              text: 'She pauses at the yellow county condemnation tag stapled to the door frame. Tears it cleanly free. Unlocks the heavy brass latch.',
            },
            { id: 'b5', type: 'slugline', text: 'INT. GLASS OBSERVATORY - CONTINUOUS' },
            {
              id: 'b6',
              type: 'action',
              text: 'Silence drops over her like velvet. Six floor-to-ceiling panes frame the churning indigo sea below. Clara sets her spectrum analyzer on the bolted oak table.',
            },
            {
              id: 'b7',
              type: 'action',
              text: 'The needle jumps. A low, impossibly clear HARMONIC HUM rises from the seaward glass. Clara presses her palm to the pane. It vibrates.',
            },
            { id: 'b8', type: 'character', text: 'CLARA' },
            { id: 'b9', type: 'parenthetical', text: '(under her breath)' },
            { id: 'b10', type: 'dialogue', text: 'Wind doesn’t hold a pitch like that.' },
            {
              id: 'b11',
              type: 'action',
              text: 'She snaps a contact microphone onto the steel rib and slips on her headphones. Through the hiss of tide, a calm male voice cuts through.',
            },
            { id: 'b12', type: 'character', text: 'DANIEL (V.O.)' },
            {
              id: 'b13',
              type: 'dialogue',
              text: 'Bearing two-four-zero. North Head, do you copy? The beacon’s off.',
            },
            {
              id: 'b14',
              type: 'action',
              text: 'Clara’s hand goes rigid on the glass. Her eyes lift to the fogged horizon.',
            },
            { id: 'b15', type: 'transition', text: 'CUT TO:' },
          ],
        },
      ],
      characters: [
        {
          id: 'char_gm_1',
          name: 'Clara Vance',
          role: 'Protagonist — Acoustic Architect',
          castingTier: 'Principal Lead',
          ageRange: '38–44',
          goal: 'Decommission her father’s observatory cleanly and leave North Head behind forever.',
          flaw: 'Uses technical precision to keep grief and human attachment at arm’s length.',
          arc: 'Moves from controlling silence to broadcasting an inconvenient truth.',
          voiceNotes: 'Measured, exact, sparing with emotion; listens longer than she speaks.',
          relationships: 'Estranged daughter of the observatory’s builder; wary ally to Julian Reyes.',
        },
        {
          id: 'char_gm_2',
          name: 'Julian Reyes',
          role: 'Harbor Archivist & Confidant',
          castingTier: 'Supporting Principal',
          ageRange: '40–48',
          goal: 'Preserve the town’s unedited maritime records before redevelopment erases them.',
          flaw: 'Avoids direct confrontation with local power brokers until pushed past the brink.',
          arc: 'Steps out from behind dusty ledgers to stand publicly beside Clara.',
          voiceNotes: 'Warm, wry, encyclopedic about tides and local history.',
          relationships: 'Knew Clara’s brother Daniel as a teenager; quiet moral counterweight to Mayor Thorne.',
        },
        {
          id: 'char_gm_3',
          name: 'Arthur Thorne',
          role: 'Antagonist — Port Commissioner',
          castingTier: 'Supporting Principal',
          ageRange: '58–66',
          goal: 'Finalize the headland marina sale before anyone inspects the 1998 logs.',
          flaw: 'Convinces himself that burying old sins is an act of civic mercy.',
          arc: 'Calm paternal facade cracks as the storm isolates the headland.',
          voiceNotes: 'Polished, grandfatherly, softly threatening beneath polite coastal manners.',
          relationships: 'Former close partner of Clara’s father; controls the demolition crew.',
        },
      ],
      seriesBible: {
        worldPremise:
          'North Head is a fog-wrapped New England maritime town suspended between old shipping lore and luxury coastal redevelopment, where every weathered structure carries an acoustic memory.',
        worldRules: [
          'Every supernatural-seeming phenomenon has a grounded physical, acoustic, or maritime explanation.',
          'The ocean weather acts as a ticking clock—storms physically isolate the peninsula from mainland help.',
          'Secrets in North Head are never spoken aloud in daylight; they live in ledgers, logs, and architecture.',
        ],
        keyLocations: [
          {
            name: 'The Glass Observatory',
            atmosphere: 'Cantilevered steel and marine glass perched above crashing indigo surf.',
            dramaticPurpose: 'Both sanctuary and resonant instrument that forces buried history to surface.',
          },
          {
            name: 'North Head Maritime Archive',
            atmosphere: 'Smells of brine, oiled oak cabinets, and yellowed harbor charts.',
            dramaticPurpose: 'Where Clara and Julian decode the timeline of the 1998 blackout.',
          },
          {
            name: 'The Breakwater Causeway',
            atmosphere: 'Low granite road flooded at king tide.',
            dramaticPurpose: 'Physical threshold trapping characters with the consequences of their choices.',
          },
        ],
        toneComparables: ['Broadchurch', 'Anatomy of a Fall', 'The Ghost Writer'],
        seasonArc:
          'Six tight episodes following the 72-hour storm window before the observatory’s scheduled demolition, peeling back one layer of the 1998 maritime cover-up per hour.',
      },
      productionPlan: {
        distributionType: 'theatrical',
        totalBudget: 480000,
        shootDays: 18,
        principalCastCount: 4,
        estimatedRuntimeMinutes: 102,
        recommendedAgreementId: 'moderate-low-budget',
        recommendedAgreementName: 'Moderate Low Budget Project Agreement (MPA)',
        estimatedCastScaleTotal: 21552,
        estimatedPensionHealth: 4741,
        executiveSummary:
          'The Glass Meridian is structured as an elevated, single-region coastal thriller ideally suited for the SAG-AFTRA Moderate Low Budget Project Agreement ($300K–$700K tier). Concentrating principal photography across three practical coastal locations maximizes atmospheric production value while keeping company moves minimal.\n\nAll principal performers will be engaged under standard MPA day/weekly minimums with a dedicated ~22% Pension & Health allocation and standalone, conspicuous Digital Replica Consent Riders if any archival voice restoration or ADR enhancement is utilized in post-production.',
        scheduleMilestones: [
          {
            phase: 'Development & Script Lock',
            duration: '6 Weeks',
            focus: 'Finalize draft, acoustic location scouting, and preliminary line-item budget.',
          },
          {
            phase: 'Signatory Filing & Pre-Production',
            duration: '5 Weeks',
            focus: 'Submit SAG-AFTRA MPA signatory packet, cast principal leads, and lock riders.',
          },
          {
            phase: 'Principal Photography',
            duration: '18 Shoot Days',
            focus: 'Shoot observatory interiors, headland exteriors, and maritime archive scenes.',
          },
          {
            phase: 'Post-Production & Sound Design',
            duration: '10 Weeks',
            focus: 'Picture lock, Atmos coastal sound mix, and Exhibit G / final cast clearance.',
          },
          {
            phase: 'Festival Premiere & Distribution',
            duration: '8 Weeks',
            focus: 'Target A-list fall festivals and specialty theatrical / prestige streaming sales.',
          },
        ],
        aiConsentChecklist: [
          {
            id: 'conspicuous-consent',
            title: 'Informed, Specific & Conspicuous Opt-In',
            requirement: 'Attach a standalone AI / Digital Replica Rider with bold all-caps terms and performer initials.',
            completed: true,
          },
          {
            id: 'advance-scan-notice',
            title: '48-Hour Advance Notice & Articulable Business Reason',
            requirement: 'Provide at least 48 hours written notice before any voice or likeness capture.',
            completed: true,
          },
          {
            id: 'scan-work-time',
            title: 'Scan Time Counts as Paid Work Time',
            requirement: 'Log any capture sessions on Exhibit G time reports at applicable principal rates.',
            completed: false,
          },
          {
            id: 'per-project-scope',
            title: 'Per-Project Scope & Transfer Accountability',
            requirement: 'Restrict digital asset usage strictly to The Glass Meridian in chain-of-title agreements.',
            completed: false,
          },
        ],
        signatorySteps: [
          'Preliminary Information Sheet & Signatory Application (4–6 weeks before shoot)',
          'Complete Script, Line-Item Budget & Shooting Schedule submission',
          'Chain of Title & Corporate Formation Documents',
          'Performer Employment Contracts with standalone AI / Digital Replica Riders (if applicable)',
          'Daily Exhibit G Performer Production Time Reports & Final Cast List',
        ],
        status: 'approved',
      },
      coverArt: {
        mode: 'gallery',
        imageUrl: GALLERY_COVERS[0].url,
        palette: 'parchment-indigo',
        authorName: 'Elena Vance',
        subtitle: 'A Novel of Memory & Sea',
        artDirectionPrompt: 'Minimalist glass observatory on a misty coastal cliff at dawn',
      },
      updatedAt: now,
    },
    {
      id: 'proj_palace_rain',
      title: 'Last Reel at the Palace',
      premise:
        'On the closing night of a 1930s art-deco cinema, a veteran projectionist discovers a missing nitrate reel spliced inside the finale—revealing the real culprit behind an unsolved studio disappearance.',
      genre: 'Neo-Noir Feature Screenplay',
      tone: 'Crisp, rain-slicked, razor-sharp dialogue',
      primaryFormat: 'screenplay',
      logline:
        'During the final midnight screening of a historic cinema, a loyal projectionist uncovers a hidden nitrate reel that implicates the city’s most celebrated producer in a forty-year-old disappearance—giving him until dawn to smuggle the proof out alive.',
      synopsis:
        'Arthur Bell has threaded 35mm prints at the Palace Cinema since he was nineteen. On the rain-drenched evening before the marquee goes dark for good, an anonymous courier slips a battered tin into the booth. Inside is seven minutes of unseen footage shot in 1986—capturing the last night starlet Vivien Cole walked onto Stage 4.',
      themes: ['Cinema & Truth', 'Loyalty vs. Legacy', 'Ghosts in Celluloid'],
      outline: [
        {
          id: 'beat_pr_1',
          act: 'Act I',
          title: 'The Final Midnight Reel',
          summary: 'Arthur prepares the last screening as rain floods the cobblestones outside the Palace.',
          stakes: 'The theater closes permanently at sunrise; everything inside goes to salvage.',
        },
        {
          id: 'beat_pr_2',
          act: 'Act II',
          title: 'Frame 412',
          summary: 'Inspecting the spliced nitrate reel, Arthur recognizes the silhouette of the theater’s new buyer in the background of an unsolved crime.',
          stakes: 'Armed men lock the lobby doors from the outside before the credits roll.',
        },
        {
          id: 'beat_pr_3',
          act: 'Act III',
          title: 'Projecting the Evidence',
          summary: 'Arthur threads the hidden footage straight onto the main screen for a packed closing-night audience of journalists and cops.',
          stakes: 'The truth burns bright in 35mm before the nitrate catches fire.',
        },
      ],
      chapters: [],
      scenes: [
        {
          id: 'sc_pr_1',
          sceneNumber: 1,
          heading: 'EXT. PALACE CINEMA - NIGHT',
          location: 'Palace Cinema Street',
          timeOfDay: 'NIGHT',
          summary: 'A lone figure crosses the rain-slicked cobblestones beneath the glowing neon marquee.',
          estimatedPages: 1.5,
          status: 'approved',
          blocks: [
            { id: 'p1', type: 'slugline', text: 'EXT. PALACE CINEMA - NIGHT' },
            {
              id: 'p2',
              type: 'action',
              text: 'Rain hammers slick cobblestones. A single iron streetlamp spills warm amber light across the curb outside the art-deco PALACE CINEMA.',
            },
            {
              id: 'p3',
              type: 'action',
              text: 'A MAN IN A TRENCH COAT (50s) pauses beneath the marquee, clutching a dented aluminum film canister tight to his ribs.',
            },
            { id: 'p4', type: 'character', text: 'ARTHUR (O.S.)' },
            { id: 'p5', type: 'dialogue', text: 'Box office closed ten minutes ago, friend.' },
            {
              id: 'p6',
              type: 'action',
              text: 'The man glances back down the empty street, then slides the metal tin through the brass ticket slot.',
            },
            { id: 'p7', type: 'character', text: 'COURIER' },
            { id: 'p8', type: 'dialogue', text: 'Good. This isn’t for the crowd. Thread reel four before midnight.' },
            { id: 'p9', type: 'transition', text: 'SMASH CUT TO:' },
          ],
        },
      ],
      characters: [
        {
          id: 'char_pr_1',
          name: 'Arthur Bell',
          role: 'Protagonist — Chief Projectionist',
          castingTier: 'Principal Lead',
          ageRange: '55–62',
          goal: 'Give the Palace Cinema one dignified final night before retirement.',
          flaw: 'Spent his life watching stories from behind glass instead of stepping into them.',
          arc: 'Steps out of the booth and takes center stage when it matters most.',
          voiceNotes: 'Dry, economical, speaks in film-booth metaphors.',
          relationships: 'Mentored the young usher Maya; quietly distrusts developer Victor Hale.',
        },
      ],
      seriesBible: {
        worldPremise: 'A rain-drenched mid-century theater district fighting extinction in the modern streaming era.',
        worldRules: [
          'All action unfolds across one unbroken rainy night inside and around the Palace Cinema.',
          'Light comes exclusively from tungsten lamps, neon marquees, and the projector beam.',
        ],
        keyLocations: [
          {
            name: 'The Projection Booth',
            atmosphere: 'Clatter of 35mm reels, ozone, warm carbon-arc glow.',
            dramaticPurpose: 'Arthur’s fortress and vantage point over the auditorium.',
          },
        ],
        toneComparables: ['Chinatown', 'Cinema Paradiso', 'Nightmare Alley'],
        seasonArc: 'Standalone tight 95-minute theatrical feature.',
      },
      productionPlan: {
        distributionType: 'theatrical',
        totalBudget: 240000,
        shootDays: 14,
        principalCastCount: 3,
        estimatedRuntimeMinutes: 95,
        recommendedAgreementId: 'ultra-low-budget',
        recommendedAgreementName: 'Ultra Low Budget Project Agreement (UPA)',
        estimatedCastScaleTotal: 6939,
        estimatedPensionHealth: 1527,
        executiveSummary:
          'Contained single-location neo-noir thriller engineered for the SAG-AFTRA Ultra Low Budget Project Agreement (under $300K), maximizing night-exterior production value around one historic practical theater.',
        scheduleMilestones: [
          {
            phase: 'Pre-Production',
            duration: '4 Weeks',
            focus: 'Lock historic theater access, UPA signatory paperwork, and camera rain rigs.',
          },
          {
            phase: 'Principal Photography',
            duration: '14 Nights',
            focus: 'Contained single-location night shoot with compact principal cast.',
          },
        ],
        aiConsentChecklist: [
          {
            id: 'conspicuous-consent',
            title: 'Informed, Specific & Conspicuous Opt-In',
            requirement: 'Required if any archival de-aging or digital voice restoration is planned.',
            completed: false,
          },
        ],
        signatorySteps: [
          'Submit UPA Signatory Application & US location confirmation',
          'File Exhibit G performer time reports daily',
        ],
        status: 'draft',
      },
      coverArt: {
        mode: 'gallery',
        imageUrl: GALLERY_COVERS[1].url,
        palette: 'noir-slate',
        authorName: 'Marcus Reid',
        subtitle: 'An Original Feature Screenplay',
        artDirectionPrompt: 'Rain-slicked art deco cinema street at twilight',
      },
      updatedAt: now,
    },
  ];
}

export function createBlankProject(params: {
  title?: string;
  premise: string;
  genre: string;
  tone: string;
  primaryFormat: StoryProject['primaryFormat'];
  authorName?: string;
}): StoryProject {
  const formatCoverIndex =
    params.primaryFormat === 'screenplay' ? 1 : params.primaryFormat === 'series-bible' ? 2 : 0;

  return {
    id: `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    title: params.title?.trim() || 'Untitled Story',
    premise: params.premise.trim(),
    genre: params.genre || 'Literary Drama',
    tone: params.tone || 'Atmospheric & Emotional',
    primaryFormat: params.primaryFormat,
    logline: '',
    synopsis: '',
    themes: [],
    outline: [],
    chapters: [],
    scenes: [],
    characters: [],
    seriesBible: {
      worldPremise: '',
      worldRules: [],
      keyLocations: [],
      toneComparables: [],
      seasonArc: '',
    },
    productionPlan: {
      distributionType: 'theatrical',
      totalBudget: 250000,
      shootDays: 14,
      principalCastCount: 4,
      estimatedRuntimeMinutes: 95,
      recommendedAgreementId: 'ultra-low-budget',
      recommendedAgreementName: 'Ultra Low Budget Project Agreement (UPA)',
      estimatedCastScaleTotal: 9252,
      estimatedPensionHealth: 2035,
      executiveSummary: '',
      scheduleMilestones: [],
      aiConsentChecklist: [],
      signatorySteps: [],
      status: 'draft',
    },
    coverArt: {
      mode: 'gallery',
      imageUrl: GALLERY_COVERS[formatCoverIndex].url,
      palette: 'parchment-indigo',
      authorName: params.authorName || 'Author Name',
      subtitle:
        params.primaryFormat === 'screenplay'
          ? 'An Original Screenplay'
          : params.primaryFormat === 'series-bible'
          ? 'Series Bible & World Guide'
          : 'A New Manuscript',
      artDirectionPrompt: params.premise.slice(0, 180),
    },
    updatedAt: new Date().toISOString(),
  };
}
