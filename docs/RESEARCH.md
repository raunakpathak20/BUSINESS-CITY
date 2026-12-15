# Business City: the psychology behind the design, with sources

This document lists every behavioural principle used in Business City, the published evidence for it, exactly where it is used in the product, and the guardrail that keeps it on the right side of the line between **persuasion** and **manipulation**.

> **A note on "brain manipulation".** You asked for psychological tricks that make people stay. Everything here is a *proven, ethical* technique: it helps people do something they already want to do (find products, grow their startup, explore). We deliberately left out dark patterns (fake scarcity, fake activity, guilt-trips, hidden charges, subscription traps). These are not just unethical: in India they are **illegal** under the CCPA *Guidelines for Prevention and Regulation of Dark Patterns, 2023*, and the government has already sent notices to large platforms under them (see section C). Dark patterns also destroy the trust a *business* city depends on.

How to read the evidence column: **Strong** = replicated many times / meta-analytic support. **Good** = solid peer-reviewed field or lab studies. **Mixed** = real but smaller or debated effect; used carefully.

---

## A. Principles used, and where

| # | Principle | What the research shows | Evidence | Where it is used in Business City |
|---|---|---|---|---|
| 1 | **Legible city (Lynch's five elements)** | People navigate and remember a city through *paths, edges, districts, nodes and landmarks*. A legible city builds a mental map, so people explore further and come back. | Strong (classic urban design) [1] | 8 coloured districts, the river as an edge, roads as paths, Founders Square and the Metro as nodes, the Stadium, Auction House and City Hall as landmarks. `client/src/world/city.js` |
| 2 | **Zero-price effect** | "Free" is treated as categorically more attractive than a tiny price, beyond what cost-benefit predicts. | Good, interpretation debated [2] | The first plot and two floors are **Free**, shown as the headline offer. `showPlot()` in `panels.js` |
| 3 | **IKEA effect** | People value things they built themselves much more, but only when they *finish* building them. | Good [3] | The founder builds their own HQ with a live 3D preview; the editor pushes to completion ("Save", grand opening). `showEditor()` |
| 4 | **Endowment effect and psychological ownership** | Once something feels like "mine", people value it more and want to keep and improve it. | Strong [4][5] | Your plot, your building, your name on the street, your colour on the minimap (red dot). Drives retention and floor upgrades. |
| 5 | **Endowed progress effect** | A loyalty card with 2 of 10 stamps already filled gets completed more often than an empty 8-stamp card. | Good [6] | The **Founder journey** starts at "2 of 9": steps the user *really has* done (account, plot). We never fake progress. `FOUNDER_STEPS` in `config.js` |
| 6 | **Goal-gradient effect** | Effort speeds up as people get closer to a reward. | Strong (Hull 1932, Kivetz et al. 2006) [7][8] | The nearest unfinished quest is always on screen with a progress bar; quest targets are small (5 visits, 3 clicks). `renderQuestMini()` in `main.js` |
| 7 | **Zeigarnik effect / open loops** | Unfinished tasks stay in mind more than finished ones. | Mixed (replications vary) [9] | Visible open checklists (journey, quests) that invite one more step. Used lightly. |
| 8 | **Loss aversion** | Losses weigh about twice as much as equal gains. | Strong [10] | Daily **streak** (don't lose it) and **use-it-or-lose-it** for idle free plots. Guardrail: one free streak freeze per week, and a 60-day warning before any plot is released. `touch()`, `sweepInactive()` |
| 9 | **Decoy effect (asymmetric dominance)** | Adding an option that is clearly worse than one target option increases choice of the target. | Good [11] | Floor packs: +1 floor ₹499, **+3 floors ₹999 (Best value)**, +6 floors ₹1,799. The +1 pack makes +3 look like the smart choice. Labels are *true* (₹333 vs ₹499 per floor). `SKUS` |
| 10 | **Anchoring** | The first number seen shifts judgement of later numbers. | Strong [12] | Premium plot price (₹4,999) is shown beside the free plot; per-floor price shown on every pack. |
| 11 | **Left-digit (charm) pricing** | ₹499 is perceived as much cheaper than ₹500 because people read the left digit first. | Good [13] | All prices end in 99. |
| 12 | **Social proof (real only)** | People follow what others like them do, and popularity signals compound. | Strong [14][15] | Skyline ranking, review stars, "N in the city now" (a real live count), City Ledger of real openings. **Never** fake counts: the demo marks sample data "Sample". |
| 13 | **Status and costly signalling** | Visible, hard-to-fake signals communicate quality. | Strong (economics) [16] | ✓ Verified (DNS-proven domain), top-3 **crowns** that cannot be bought, building height. |
| 14 | **Reputation systems build trust between strangers** | Sellers with a reputation earn more, and buyers trust them more. | Good [17] | Reviews: one per person, not on your own HQ, minimum length, rating counts in rank only after 3 reviews. |
| 15 | **Market for lemons** | When buyers cannot judge quality, good sellers leave the market. Fix it with information and verification. | Strong [18] | The Auction House requires a data room, shows verification status and revenue multiple, gates access behind an introduction and NDA checkbox. |
| 16 | **Reciprocity** | People return favours, even small ones. | Strong [19][14] | Startups give visitors **perks**; visitors give reviews and attention. Free value first, payment later. |
| 17 | **Foot-in-the-door / commitment and consistency** | A small first yes makes a bigger later yes more likely. | Good [20] | Free plot → name → products → share → paid floors. Each step is small. |
| 18 | **Self-determination theory** | Lasting motivation comes from autonomy, competence and relatedness, not from rewards alone. | Strong [21] | Autonomy: full customisation. Competence: quests, Skyline, analytics. Relatedness: live avatars, guestbook, pitch voting. |
| 19 | **Peak-end rule** | People judge an experience mostly by its peak and its end. | Strong [22] | Fireworks for a grand opening and for finished quests: deliberate positive peaks. `fx.js` |
| 20 | **Curiosity gap** | A small, specific gap in knowledge motivates people to close it. | Good [23] | Analytics Pro shows what it would reveal (clicks per product) before purchase; locked interiors on higher floors. Never misleading. |
| 21 | **Proteus effect** | People behave in line with how their avatar looks. | Good [24] | A tidy, professional avatar style with custom colours, to set a professional tone in a business city. |
| 22 | **Third place** | People return to informal public places where they meet others (cafés, plazas). | Theory, widely used [25] | Founders Square with fountain, stadium and live presence: a place to "hang out", not only to transact. |
| 23 | **Mere exposure** | Repeated exposure increases liking. | Strong [26] | Billboards and Featured beams make brands seen repeatedly; districts keep similar startups near each other. |
| 24 | **Fogg behaviour model (B = MAP)** | Behaviour happens when motivation, ability and a prompt meet. | Model, widely used [27] | Every screen has one clear prompt ("E · Enter", "Claim this plot"); actions are one click (high ability). |
| 25 | **Labor illusion / operational transparency** | Showing the work being done raises perceived value. | Good [28] | The live 3D preview shows your building changing as you edit; quests show progress counts. |
| 26 | **Viral content and social currency** | People share what makes them look good and what evokes high-arousal emotions such as awe. | Good [29][30] | Shareable HQ link, website badge ("Visit our HQ in Business City"), grand opening, crowns: things founders are proud to post. |
| 27 | **Two-sided network effects** | A platform's value grows with users on the *other* side; you must solve the chicken-and-egg problem. | Strong (economics) [31][32] | Visitors get quests, coins and perks (demand side); founders get free HQs and analytics (supply side). Investors and buyers are a third side. |
| 28 | **Aesthetic-usability effect and web credibility** | Good-looking interfaces are perceived as easier and more credible. | Good [33][34] | A consistent, calm visual system; verified badges; clear prices and policies. |
| 29 | **Defaults** | People tend to stay with the default option. | Strong [35] | Sensible defaults everywhere (random good template, 2 floors, perk price 50 coins). No pre-ticked paid add-ons. |
| 30 | **Gamification works, modestly** | Meta-analyses find small-to-medium positive effects, strongest when game elements support a real goal. | Mixed–good [36][37] | Coins, quests and ranks are tied to real goals (discovering products, getting feedback), not points for their own sake. |

### Added with the realistic city (walk, scooter, car, LED screens)

| # | Principle | What it says | Evidence | Where it is used |
|---|---|---|---|---|
| 31 | **Place illusion and plausibility** | In a virtual world, people respond realistically when the world looks like a place and behaves the way they expect. | Good [47] | Human-scale streets, working traffic lights, traffic that keeps left and stops for you, day and night, reflective glass. `city.js`, `vehicles.js`, `env.js` |
| 32 | **Eyes on the street** | Streets with many people and active shopfronts feel safe and attractive, and people stay longer. | Classic urbanism, widely replicated in practice [49] | Pedestrians on every sidewalk; shop, café and showroom ground floors; outdoor seating. `people.js`, `buildings.js` |
| 33 | **Soft edges / active frontages** | People linger where ground floors are open and interesting rather than blank walls. | Observational studies [50] | Every HQ has a transparent, lit ground floor. Empty plots are tidy lawns marked AVAILABLE, not blank lots or construction clutter. |
| 34 | **Ads must be identifiable as ads** | Disguised advertising misleads consumers. | Regulation and self-regulation [43][48] | Every paid slide on the LED network carries an "Ad" label; city promos only state true facts. `screens.js` |

### Added with the visitor traffic engine (deals, coin drops, passport, jet, SEO pages)

Founders are the easy side of this market: a free HQ is an easy yes. Visitors are the hard side, because they need a reason to come and a reason to come back. Andrew Chen calls this the "hard side" of a network, and the cold start is won by serving it first [51]. Everything below exists to give a visitor a concrete reason to show up, walk somewhere new and see businesses.

| # | Principle | What it says | Evidence | Where it is used |
|---|---|---|---|---|
| 35 | **Serve the hard side; come for the tool, stay for the network** | A network starts when the hard-to-get side gets value even before the network is big. Single-player value brings people in; the network keeps them. | Practitioner synthesis [51][52] | Visitors get value on day one with no other people present: deals, jobs, free coin crates, the jet and Sky Rings. |
| 36 | **Location rewards move people** | Pokémon GO's sponsored locations sent players to real stores. Niantic billed sponsors on a cost-per-visit model (under US$0.50 per daily unique visit); McDonald's Japan activated about 3,000 stores, at about 2,000 visitors a day at peak. A JMIR study found Pokémon GO raised players' daily steps, but the effect faded after about six weeks. | Company figures reported by TechCrunch [53]; peer-reviewed study [54] | Coin crates at 6 HQ doors a day (the same crates for everyone, so people meet at them), plus a paid **Daily coin drop** (₹999/week) for a guaranteed crate. Daily cap and no cash value. Because the effect fades, crates change daily and are one of several reasons to visit, not the only one. |
| 37 | **The zero-price effect** | "Free" is not just a low price: people choose a free item far more often than the price difference predicts. | Strong, replicated [55] | City Deals marked **Free** are sorted first and shown in green. A founder can only tick "free" if no purchase is needed; misleading deals are removed. |
| 38 | **Effort as the price of a reward** | Here the price of a deal is a visit, not money. The visit is the thing the founder wants, so the reward and the business goal are the same act. | Design choice built on [36][37] | A deal's code unlocks only after the visitor walks into the HQ. It unlocks automatically on entry, so nobody has to hunt for a button. |
| 39 | **Collections and goal gradient** | People speed up as they get close to finishing a set, and partial progress motivates more than none. | Strong [6][8] | City Passport: 17 permanent stamps (8 districts, 5 landmarks, Sky Rings, 10/25/50 HQs). Finishing the core set makes you a Citizen (+200 coins). Stamps never expire, so there is no loss-based pressure. |
| 40 | **Brand worlds draw visitors when they offer play** | Nike's Roblox world (Nikeland) drew millions of visits because people could play in it, not just look at it. | Industry figures, not peer-reviewed [56] | The jet, the Sky Tour and the weekly Sky Rings race make the city itself fun to be in. Ring gates can carry the names of paid screen advertisers, always labelled as sponsored. |
| 41 | **Built-in sharing loops** | Every Hotmail email carried an invitation, so each user advertised the product. | Classic case [57] | The HQ link and website badge credit the HQ that brought each newcomer. Newcomers get a 25-coin welcome gift. The top 3 **Crowd Pullers** each week are featured free for 7 days. |
| 42 | **Be findable: one useful page per entity** | Search engines index pages, not 3D scenes. Sites like Tripadvisor and Zillow grow by giving every entity its own useful page; structured data helps search engines understand it. | Search engine documentation [58]; the traffic figures in industry case studies are vendor estimates, so we do not rely on them | Every HQ has a server-rendered page (`/b/:id`) with OpenGraph and schema.org data, plus `/city`, `/deals`, `/jobs`, `sitemap.xml` and `robots.txt`. Sample (fictional) HQs are `noindex` and left out of the sitemap. |

### Added with the New York layout, anchor HQs, the map and photo mode

| # | Principle | What it says | Evidence | Where it is used |
|---|---|---|---|---|
| 43 | **The anchor-store effect** | In shopping malls, big "anchor" stores bring the footfall that smaller shops live on. Mall owners know this: anchors pay far less rent per square foot (a subsidy of at least 72% of what other tenants pay), and the smaller stores pay a premium to be near them. | Strong, peer-reviewed economics [59][60] | Business City HQ, the biggest building in the district, stands in the middle of Founders Square with every city service inside, so every newcomer passes the premium plots around the square. Four garden squares give the same pull to the 32 plots that face them. |
| 44 | **Legibility: people need to know where they are** | People enjoy and return to places they can picture: clear paths, edges, districts, nodes and landmarks. A city that cannot be "read" feels confusing and tiring. | Classic urban design research [61] | A Manhattan grid with named streets, a park and a river as edges, tall anchor towers as landmarks, an area name in the HUD, and a full map with "you are here", scale bar and distances. |
| 45 | **Clutter reduces what people notice** | Visual clutter makes search slower and less accurate; a calmer scene lets the important things stand out. | Good, vision science [62] | Removed hoardings, cranes and floating holograms; screens no longer blink or fade to black; only the plot you are near shows its hologram. |
| 46 | **People share things that make them look good** | Content that is useful or gives "social currency" is shared more. | Good [29][30] | Photo mode puts a clean caption strip (city, place, date) on what you see, and "Copy link to this spot" drops a friend on the same spot. Every shared photo is an invitation. |




| Idea | Why careful | What we did |
|---|---|---|
| **Choice overload** ("too many options demotivate") | A meta-analysis of 50 experiments found an average effect of about zero, with large variation. [38][39] | We still keep choices small (6 templates, 3 floor packs) for speed, but we do not rely on it. |
| **Variable rewards** (slot-machine style) | Dopamine responds to unpredictable rewards [40], and that is exactly why loot boxes are criticised. [41] | No random rewards, no gambling, no paid randomness. Coins have **no cash value**. The weekly Pitch Battle is unpredictable only because people vote. |
| **Scarcity** | Real scarcity raises perceived value [42], but *fake* scarcity is a banned dark pattern in India. | Plot counts and billboard availability are **real** numbers from the database ("N of 144 plots open" on the map; billboards really sell out at 4). |

## C. Dark patterns we deliberately did NOT use (and why it protects you)

India's Central Consumer Protection Authority notified the **Guidelines for Prevention and Regulation of Dark Patterns, 2023** on 30 November 2023 under the Consumer Protection Act, 2019. They list 13 specified dark patterns, including *false urgency, basket sneaking, confirm shaming, forced action, subscription trap, interface interference, bait and switch, drip pricing, disguised advertisement, nagging, trick questions, SaaS billing and rogue malware*. [43] In May 2025 the ministry issued notices to several large platforms under these guidelines. The US FTC [44] and academic research [45][46] describe the same patterns.

| Banned or harmful pattern | How Business City avoids it |
|---|---|
| False urgency or scarcity | Every count is real. No countdown timers on purchases. |
| Fake social proof | Live count only on the real server; demo data is labelled "Sample". |
| Confirm shaming | Every "No" button is neutral ("Not now", "Cancel"). |
| Subscription trap / SaaS billing | No auto-renewal at all: every purchase is a fixed 30- or 7-day pass. |
| Drip pricing / basket sneaking | One price shown up front, nothing added at checkout. |
| Disguised advertisement | Paid placements are labelled ("Featured", billboards are visibly billboards). |
| Pay-to-win ranks | The Skyline rank and crowns cannot be bought; only engagement counts. |
| Nagging | One welcome screen, dismissible, never repeated once seen. |
| Loot boxes / random payouts | Coin crates always give the same 15 coins; which HQs get crates is random, the reward is not. Daily cap of 10. |
| Fake "free" | A deal can only be marked Free if no purchase is needed; the editor says so and misleading deals are taken down. |
| Bought social proof | Crowd Puller credit counts people who arrive through an HQ's link, deduplicated per IP per hour; bots and link-preview fetchers are ignored. |

---

## Sources

1. Lynch, K. (1960). *The Image of the City.* MIT Press.
2. Shampanier, K., Mazar, N., & Ariely, D. (2007). Zero as a special price: The true value of free products. *Marketing Science, 26*(6), 742–757. https://doi.org/10.1287/mksc.1060.0254
3. Norton, M. I., Mochon, D., & Ariely, D. (2012). The IKEA effect: When labor leads to love. *Journal of Consumer Psychology, 22*(3), 453–460. https://doi.org/10.1016/j.jcps.2011.08.002 (open copy: https://dash.harvard.edu/handle/1/12136084)
4. Kahneman, D., Knetsch, J. L., & Thaler, R. H. (1990). Experimental tests of the endowment effect and the Coase theorem. *Journal of Political Economy, 98*(6), 1325–1348.
5. Pierce, J. L., Kostova, T., & Dirks, K. T. (2001). Toward a theory of psychological ownership in organizations. *Academy of Management Review, 26*(2), 298–310.
6. Nunes, J. C., & Drèze, X. (2006). The endowed progress effect: How artificial advancement increases effort. *Journal of Consumer Research, 32*(4), 504–512. https://ideas.repec.org/a/oup/jconrs/v32y2006i4p504-512.html
7. Hull, C. L. (1932). The goal-gradient hypothesis and maze learning. *Psychological Review, 39*(1), 25–43.
8. Kivetz, R., Urminsky, O., & Zheng, Y. (2006). The goal-gradient hypothesis resurrected: Purchase acceleration, illusionary goal progress, and customer retention. *Journal of Marketing Research, 43*(1), 39–58. https://business.columbia.edu/sites/default/files-efs/pubfiles/1200/goalgradient.pdf
9. Zeigarnik, B. (1927). Über das Behalten von erledigten und unerledigten Handlungen. *Psychologische Forschung, 9*, 1–85.
10. Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. *Econometrica, 47*(2), 263–291.
11. Huber, J., Payne, J. W., & Puto, C. (1982). Adding asymmetrically dominated alternatives: Violations of regularity and the similarity hypothesis. *Journal of Consumer Research, 9*(1), 90–98.
12. Tversky, A., & Kahneman, D. (1974). Judgment under uncertainty: Heuristics and biases. *Science, 185*(4157), 1124–1131.
13. Thomas, M., & Morwitz, V. (2005). Penny wise and pound foolish: The left-digit effect in price cognition. *Journal of Consumer Research, 32*(1), 54–64.
14. Cialdini, R. B. (2021). *Influence, New and Expanded: The Psychology of Persuasion.* Harper Business.
15. Salganik, M. J., Dodds, P. S., & Watts, D. J. (2006). Experimental study of inequality and unpredictability in an artificial cultural market. *Science, 311*(5762), 854–856.
16. Spence, M. (1973). Job market signaling. *Quarterly Journal of Economics, 87*(3), 355–374.
17. Resnick, P., Zeckhauser, R., Swanson, J., & Lockwood, K. (2006). The value of reputation on eBay: A controlled experiment. *Experimental Economics, 9*(2), 79–101.
18. Akerlof, G. A. (1970). The market for "lemons": Quality uncertainty and the market mechanism. *Quarterly Journal of Economics, 84*(3), 488–500.
19. Regan, D. T. (1971). Effects of a favor and liking on compliance. *Journal of Experimental Social Psychology, 7*(6), 627–639.
20. Freedman, J. L., & Fraser, S. C. (1966). Compliance without pressure: The foot-in-the-door technique. *Journal of Personality and Social Psychology, 4*(2), 195–202.
21. Ryan, R. M., & Deci, E. L. (2000). Self-determination theory and the facilitation of intrinsic motivation, social development, and well-being. *American Psychologist, 55*(1), 68–78.
22. Kahneman, D., Fredrickson, B. L., Schreiber, C. A., & Redelmeier, D. A. (1993). When more pain is preferred to less: Adding a better end. *Psychological Science, 4*(6), 401–405.
23. Loewenstein, G. (1994). The psychology of curiosity: A review and reinterpretation. *Psychological Bulletin, 116*(1), 75–98.
24. Yee, N., & Bailenson, J. (2007). The Proteus effect: The effect of transformed self-representation on behavior. *Human Communication Research, 33*(3), 271–290. https://doi.org/10.1111/j.1468-2958.2007.00299.x
25. Oldenburg, R. (1989). *The Great Good Place.* Paragon House.
26. Zajonc, R. B. (1968). Attitudinal effects of mere exposure. *Journal of Personality and Social Psychology, 9*(2, Pt. 2), 1–27.
27. Fogg, B. J. (2009). A behavior model for persuasive design. *Proceedings of Persuasive '09*, Article 40.
28. Buell, R. W., & Norton, M. I. (2011). The labor illusion: How operational transparency increases perceived value. *Management Science, 57*(9), 1564–1579. https://doi.org/10.1287/mnsc.1110.1376
29. Berger, J., & Milkman, K. L. (2012). What makes online content viral? *Journal of Marketing Research, 49*(2), 192–205.
30. Berger, J. (2013). *Contagious: Why Things Catch On.* Simon & Schuster.
31. Katz, M. L., & Shapiro, C. (1985). Network externalities, competition, and compatibility. *American Economic Review, 75*(3), 424–440.
32. Rochet, J.-C., & Tirole, J. (2003). Platform competition in two-sided markets. *Journal of the European Economic Association, 1*(4), 990–1029.
33. Kurosu, M., & Kashimura, K. (1995). Apparent usability vs. inherent usability. *CHI '95 Conference Companion*, 292–293.
34. Fogg, B. J., et al. (2003). How do users evaluate the credibility of Web sites? *Proceedings of DUX 2003.*
35. Johnson, E. J., & Goldstein, D. (2003). Do defaults save lives? *Science, 302*(5649), 1338–1339.
36. Hamari, J., Koivisto, J., & Sarsa, H. (2014). Does gamification work? A literature review of empirical studies on gamification. *Proceedings of HICSS 2014*, 3025–3034.
37. Sailer, M., & Homner, L. (2020). The gamification of learning: A meta-analysis. *Educational Psychology Review, 32*(1), 77–112. https://doi.org/10.1007/s10648-019-09498-w
38. Iyengar, S. S., & Lepper, M. R. (2000). When choice is demotivating. *Journal of Personality and Social Psychology, 79*(6), 995–1006.
39. Scheibehenne, B., Greifeneder, R., & Todd, P. M. (2010). Can there ever be too many options? A meta-analytic review of choice overload. *Journal of Consumer Research, 37*(3), 409–425. https://ideas.repec.org/a/oup/jconrs/v37y2010i3p409-425.html
40. Schultz, W., Dayan, P., & Montague, P. R. (1997). A neural substrate of prediction and reward. *Science, 275*(5306), 1593–1599.
41. Zendle, D., & Cairns, P. (2018). Video game loot boxes are linked to problem gambling: Results of a large-scale survey. *PLOS ONE, 13*(11), e0206767.
42. Worchel, S., Lee, J., & Adewole, A. (1975). Effects of supply and demand on ratings of object value. *Journal of Personality and Social Psychology, 32*(5), 906–914.
43. Central Consumer Protection Authority, Government of India (2023). *Guidelines for Prevention and Regulation of Dark Patterns, 2023* (notified 30 Nov 2023). Press release: https://pib.gov.in/PressReleasePage.aspx?PRID=1983994 · Draft text: https://consumeraffairs.nic.in
44. U.S. Federal Trade Commission (2022). *Bringing Dark Patterns to Light* (staff report, September 2022).
45. Gray, C. M., Kou, Y., Battles, B., Hoggatt, J., & Toombs, A. L. (2018). The dark (patterns) side of UX design. *Proceedings of CHI 2018*, Paper 534.
46. Mathur, A., et al. (2019). Dark patterns at scale: Findings from a crawl of 11K shopping websites. *Proceedings of the ACM on Human-Computer Interaction, 3*(CSCW), Article 81.

47. Slater, M. (2009). Place illusion and plausibility can lead to realistic behaviour in immersive virtual environments. *Philosophical Transactions of the Royal Society B, 364*(1535), 3549–3557. https://doi.org/10.1098/rstb.2009.0138
48. Advertising Standards Council of India. *The Code for Self-Regulation of Advertising Content in India* (principle that advertisements must be clearly distinguishable as such; see also the ASCI guidelines on influencer advertising). https://www.ascionline.in
49. Jacobs, J. (1961). *The Death and Life of Great American Cities.* Random House.
50. Gehl, J. (2010). *Cities for People.* Island Press.

51. Chen, A. (2021). *The Cold Start Problem: How to Start and Scale Network Effects.* Harper Business.
52. Dixon, C. (2015, January 31). Come for the tool, stay for the network. *cdixon.org.* https://cdixon.org/2015/01/31/come-for-the-tool-stay-for-the-network
53. TechCrunch (2017, May 31). Pokémon GO reveals sponsors like McDonald's pay it up to $0.50 per visitor. https://techcrunch.com/2017/05/31/pokemon-go-sponsorship-price · See also TechCrunch (2016, July 11), Pokémon Go is doing what few apps can: driving real-world traffic. https://techcrunch.com/2016/07/11/pokemon-go-is-doing-what-few-apps-can-driving-real-world-traffic
54. Althoff, T., White, R. W., & Horvitz, E. (2016). Influence of Pokémon Go on physical activity: Study and implications. *Journal of Medical Internet Research, 18*(12), e315. https://doi.org/10.2196/jmir.6759
55. Shampanier, K., Mazar, N., & Ariely, D. (2007). Zero as a special price: The true value of free products. *Marketing Science, 26*(6), 742–757. https://doi.org/10.1287/mksc.1060.0254
56. Nike's Roblox world "Nikeland": visitor numbers as reported in the trade press (for example The Drum, 2022: about 7 million visitors in its first months, later reported at over 20 million). Company-reported figures; treat them as indicative.
57. Penenberg, A. L. (2009). *Viral Loop: From Facebook to Twitter, How Today's Smartest Businesses Grow Themselves.* Hyperion.
58. Google Search Central. *Introduction to structured data markup* and *Organization structured data*, https://developers.google.com/search/docs/appearance/structured-data · Sitemaps protocol, https://www.sitemaps.org/protocol.html

59. Pashigian, B. P., & Gould, E. D. (1998). Internalizing externalities: The pricing of space in shopping malls. *Journal of Law and Economics, 41*(1), 115–142. https://ideas.repec.org/a/ucp/jlawec/v41y1998i1p115-42.html
60. Gould, E. D., Pashigian, B. P., & Prendergast, C. J. (2005). Contracts, externalities, and incentives in shopping malls. *Review of Economics and Statistics, 87*(3), 411–422. https://econpapers.repec.org/RePEc:tpr:restat:v:87:y:2005:i:3:p:411-422
61. Lynch, K. (1960). *The Image of the City.* MIT Press.
62. Rosenholtz, R., Li, Y., & Nakano, L. (2007). Measuring visual clutter. *Journal of Vision, 7*(2), 17. https://doi.org/10.1167/7.2.17

*Verified online while writing: 2, 3, 6, 8, 24, 28, 37, 39, 43, 53, 59, 60 (citation details and DOIs). The others are standard references; check page numbers before publishing them in a paper or pitch deck.*
