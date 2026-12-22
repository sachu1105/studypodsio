/**
 * Curated current affairs for Kerala High Court Assistant aspirants (2026).
 * Every item was checked against the linked source in December 2026. Summaries are in our own words.
 * Used by scripts/seed-current-affairs.ts.
 */
import type { CaCategoryKey } from "../src/lib/ca/constants";

type Option = "a" | "b" | "c" | "d";

export type SeedCaItem = {
  title: string;
  summaryMd: string;
  category: CaCategoryKey;
  eventDate: string; // YYYY-MM-DD
  sourceName: string;
  sourceUrl: string;
  mcqs: { q: string; a: string; b: string; c: string; d: string; correct: Option; explanation: string }[];
};

export const caSeedItems: SeedCaItem[] = [
  // ── Kerala ────────────────────────────────────────────────────────
  {
    title: "Kerala officially becomes 'Keralam'",
    summaryMd:
      "The state's official name changed from **Kerala** to **Keralam** when the Kerala (Alteration of Name) Act, 2026 came into force on **25 August 2026**.\n\n- The Kerala Legislative Assembly unanimously backed the Bill on 1 July 2026.\n- Lok Sabha passed it on 11 August and Rajya Sabha on 12 August 2026; President Droupadi Murmu gave assent.\n- Changing a state's name is done by Parliament under **Article 3** of the Constitution, after the President refers the Bill to the state legislature for its views.",
    category: "kerala",
    eventDate: "2026-08-25",
    sourceName: "Onmanorama",
    sourceUrl: "https://www.onmanorama.com/news/kerala/2026/08/26/its-official-kerala-is-now-keralam-as-centre-notifies-name-change.html",
    mcqs: [
      {
        q: "Under which Article of the Constitution did Parliament change the name of Kerala to Keralam in 2026?",
        a: "Article 1",
        b: "Article 3",
        c: "Article 356",
        d: "Article 368",
        correct: "b",
        explanation:
          "Article 3 empowers Parliament to form new states and alter the areas, boundaries or names of existing states. The Kerala (Alteration of Name) Act, 2026 took effect on 25 August 2026.",
      },
    ],
  },
  {
    title: "V.D. Satheesan sworn in as Chief Minister; UDF returns after 10 years",
    summaryMd:
      "Congress leader **V.D. Satheesan** took oath as Chief Minister on **18 May 2026** in Thiruvananthapuram, heading a 20-member cabinet.\n\n- The Congress-led **UDF won 102 of 140 seats**, ending two consecutive terms of the CPI(M)-led LDF.\n- Satheesan represents **Paravur** (Ernakulam) and was Leader of the Opposition in the previous Assembly.\n- Governor **Rajendra Vishwanath Arlekar** administered the oath.",
    category: "kerala",
    eventDate: "2026-05-18",
    sourceName: "India Today NE",
    sourceUrl:
      "https://www.indiatodayne.in/national/story/v-d-satheesan-sworn-in-as-kerala-chief-minister-heads-20-member-cabinet-1393511-2026-05-18",
    mcqs: [
      {
        q: "V.D. Satheesan, who became Chief Minister of Kerala in May 2026, represents which Assembly constituency?",
        a: "Puthuppally",
        b: "Dharmadam",
        c: "Paravur",
        d: "Haripad",
        correct: "c",
        explanation:
          "Satheesan represents Paravur in Ernakulam district. The UDF won 102 of 140 seats in the 2026 Assembly election.",
      },
    ],
  },
  {
    title: "Ezhuthachan Puraskaram 2026 for Maythil Radhakrishnan",
    summaryMd:
      "Writer **Maythil Radhakrishnan** was chosen for the **Ezhuthachan Puraskaram 2026**, Kerala government's highest literary honour, announced on 1 November 2026 (Kerala Piravi).\n\n- The award carries **₹5 lakh** and a citation.\n- Instituted in **1993**; the first recipient was **Sooranad Kunjan Pillai**.\n- The 2025 award went to poet K.G. Sankara Pillai.",
    category: "awards",
    eventDate: "2026-11-01",
    sourceName: "Onmanorama",
    sourceUrl: "https://www.onmanorama.com/news/kerala/2026/11/01/methil-radhakrishnan-wins-ezhuthachan-award.html",
    mcqs: [
      {
        q: "Who was selected for the Ezhuthachan Puraskaram 2026?",
        a: "K.G. Sankara Pillai",
        b: "Maythil Radhakrishnan",
        c: "R. Rajasree",
        d: "E. Santhosh Kumar",
        correct: "b",
        explanation:
          "Maythil Radhakrishnan received the 2026 Ezhuthachan Puraskaram (₹5 lakh). K.G. Sankara Pillai won it in 2025.",
      },
      {
        q: "Who was the first recipient of the Ezhuthachan Puraskaram, instituted in 1993?",
        a: "Thakazhi Sivasankara Pillai",
        b: "Vaikom Muhammad Basheer",
        c: "Sooranad Kunjan Pillai",
        d: "O.N.V. Kurup",
        correct: "c",
        explanation: "Sooranad Kunjan Pillai received the first Ezhuthachan Puraskaram in 1993.",
      },
    ],
  },
  {
    title: "50th Vayalar Award for R. Rajasree's 'Aathreyakam'",
    summaryMd:
      "Writer **R. Rajasree** won the **50th Vayalar Ramavarma Literary Award** for her novel ***Aathreyakam***, announced in early October 2026.\n\n- Given by the **Vayalar Ramavarma Memorial Trust**: ₹1 lakh, a bronze sculpture designed by **Kanayi Kunhiraman** and a citation.\n- Presented on 27 October, the poet Vayalar's death anniversary, at Nishagandhi Auditorium, Thiruvananthapuram.\n- 2025 winner: E. Santhosh Kumar (*Thapomayiyude Achan*).",
    category: "awards",
    eventDate: "2026-10-04",
    sourceName: "Onmanorama",
    sourceUrl: "https://www.onmanorama.com/news/kerala/2026/10/04/r-rajasree-s-athreyakam-wins-50th-vayalar-literary-award.html",
    mcqs: [
      {
        q: "Which work won the 50th Vayalar Award (2026)?",
        a: "Thapomayiyude Achan",
        b: "Kattoorkadavu",
        c: "Meesha",
        d: "Aathreyakam",
        correct: "d",
        explanation:
          "R. Rajasree's Aathreyakam won the 50th Vayalar Award. Thapomayiyude Achan (2025), Kattoorkadavu (2024) and Meesha (2022) are earlier winners.",
      },
    ],
  },
  {
    title: "31st IFFK opens in Thiruvananthapuram (11–18 December)",
    summaryMd:
      "The **31st International Film Festival of Kerala (IFFK)** runs from **11 to 18 December 2026** in Thiruvananthapuram, with over 250 films and round-the-clock screenings for the first time.\n\n- Opening film: Cristian Mungiu's *Fjord*.\n- Iranian filmmaker **Mohsen Makhmalbaf** receives the Lifetime Achievement Award.\n- IFFK is organised by the **Kerala State Chalachitra Academy**; its top competition prize is the **Suvarna Chakoram** (Golden Crow Pheasant).",
    category: "kerala",
    eventDate: "2026-12-11",
    sourceName: "Onmanorama",
    sourceUrl:
      "https://www.onmanorama.com/entertainment/entertainment-news/2026/12/11/31st-iffk-begins-mohsen-makhmalbaf-to-receive-lifetime-achievement-award.html",
    mcqs: [
      {
        q: "Who received the Lifetime Achievement Award at the 31st IFFK (2026)?",
        a: "Mohsen Makhmalbaf",
        b: "Cristian Mungiu",
        c: "Adoor Gopalakrishnan",
        d: "Asghar Farhadi",
        correct: "a",
        explanation:
          "Iranian filmmaker Mohsen Makhmalbaf received the Lifetime Achievement Award. Cristian Mungiu's Fjord was the opening film.",
      },
      {
        q: "The International Film Festival of Kerala is organised by:",
        a: "Kerala State Film Development Corporation",
        b: "Kerala State Chalachitra Academy",
        c: "Directorate of Film Festivals, Government of India",
        d: "Kerala Sangeetha Nataka Akademi",
        correct: "b",
        explanation: "IFFK is organised by the Kerala State Chalachitra Academy for the state government. Its top prize is the Suvarna Chakoram.",
      },
    ],
  },
  {
    title: "₹1,000 crore housing schemes launched for SC and ST families",
    summaryMd:
      "Chief Minister V.D. Satheesan launched two housing schemes on **11 December 2026** with an outlay of about **₹1,000.20 crore**.\n\n- The **K.R. Narayanan Housing Scheme** covers **25,000 Scheduled Caste** families.\n- A tribal housing scheme named after **Karinthandan** covers **7,000 Scheduled Tribe** families.\n- In all, about 32,000 families are to get homes.",
    category: "schemes",
    eventDate: "2026-12-11",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/keralam-govt-launches-two-housing-schemes/",
    mcqs: [
      {
        q: "The housing scheme for Scheduled Caste families launched by the Keralam government in December 2026 is named after:",
        a: "Ayyankali",
        b: "Sree Narayana Guru",
        c: "K.R. Narayanan",
        d: "Pandit Karuppan",
        correct: "c",
        explanation:
          "The K.R. Narayanan Housing Scheme covers 25,000 SC families; a separate scheme named after Karinthandan covers 7,000 ST families.",
      },
    ],
  },
  {
    title: "Priyadarshini scheme: free KSRTC travel for women",
    summaryMd:
      "Under the **Priyadarshini** scheme, women and transgender persons can travel **free on KSRTC ordinary buses** from **15 June 2026**.\n\n- It was one of the first decisions of the new UDF government.\n- The government also announced a 'Pink Chitty' through KSFE to help women save the money they no longer spend on fares.",
    category: "schemes",
    eventDate: "2026-06-15",
    sourceName: "Asianet Newsable",
    sourceUrl: "https://newsable.asianetnews.com/india/kerala-launches-priyadarshini-scheme-for-free-bus-travel-for-women-articleshow-egfzbm7",
    mcqs: [
      {
        q: "What is the name of Kerala's scheme for free travel for women on KSRTC ordinary buses, in force from 15 June 2026?",
        a: "Priyadarshini",
        b: "Snehapoorvam",
        c: "Kudumbashree Yatra",
        d: "Pink Patrol",
        correct: "a",
        explanation: "The Priyadarshini scheme gives women and transgender persons free travel on KSRTC ordinary services.",
      },
    ],
  },

  // ── Judiciary & appointments ─────────────────────────────────────
  {
    title: "Justice Soumen Sen is Chief Justice of the Kerala High Court",
    summaryMd:
      "**Justice Soumen Sen** was sworn in as **Chief Justice of the Kerala High Court** on **10 January 2026**, on transfer from the **Meghalaya High Court**, where he was Chief Justice.\n\n- He succeeded **Justice Nitin Madhukar Jamdar**, who retired on 9 January 2026.\n- High Court judges, including Chief Justices, are appointed under **Article 217**; transfers between High Courts are made under **Article 222**.\n- The Kerala High Court sits at **Ernakulam (Kochi)** and also has jurisdiction over **Lakshadweep**.",
    category: "appointments",
    eventDate: "2026-01-10",
    sourceName: "All India Radio News",
    sourceUrl: "https://www.newsonair.gov.in/justice-soumen-sen-sworn-in-as-chief-justice-of-kerala-high-court/",
    mcqs: [
      {
        q: "Justice Soumen Sen was transferred to the Kerala High Court as Chief Justice in January 2026 from which High Court?",
        a: "Calcutta High Court",
        b: "Meghalaya High Court",
        c: "Bombay High Court",
        d: "Patna High Court",
        correct: "b",
        explanation:
          "He was Chief Justice of the Meghalaya High Court and took charge in Kerala on 10 January 2026, succeeding Justice Nitin Madhukar Jamdar.",
      },
      {
        q: "Apart from the State of Kerala, the Kerala High Court has jurisdiction over:",
        a: "Puducherry",
        b: "Andaman and Nicobar Islands",
        c: "Lakshadweep",
        d: "Mahe only",
        correct: "c",
        explanation: "The Kerala High Court at Ernakulam has jurisdiction over Kerala and the Union Territory of Lakshadweep.",
      },
    ],
  },
  {
    title: "Justice Surya Kant: 53rd Chief Justice of India",
    summaryMd:
      "**Justice Surya Kant** is the **53rd Chief Justice of India**, sworn in on **24 November 2025** after Justice B.R. Gavai retired. He is due to retire on **9 February 2027**.\n\n- The CJI is appointed by the President under **Article 124(2)**.\n- By convention, the senior-most Supreme Court judge is appointed CJI. Supreme Court judges retire at **65**.\n- Justice Surya Kant hails from Haryana and earlier served as Chief Justice of the Himachal Pradesh High Court.",
    category: "appointments",
    eventDate: "2025-11-24",
    sourceName: "Supreme Court of India",
    sourceUrl: "https://www.sci.gov.in/chief-justice-judges/",
    mcqs: [
      {
        q: "Who is the 53rd Chief Justice of India?",
        a: "Justice B.R. Gavai",
        b: "Justice Sanjiv Khanna",
        c: "Justice Surya Kant",
        d: "Justice Vikram Nath",
        correct: "c",
        explanation:
          "Justice Surya Kant took oath as the 53rd CJI on 24 November 2025, succeeding Justice B.R. Gavai (52nd). His term runs until 9 February 2027.",
      },
    ],
  },
  {
    title: "Collegium clears 5 Kerala HC additional judges as permanent",
    summaryMd:
      "On **23 September 2026** the Supreme Court Collegium recommended making five **Additional Judges of the Kerala High Court** permanent: Justices **P. Krishna Kumar, K.V. Jayakumar, Muralee Krishna S., Jobin Sebastian and P.V. Balakrishnan**.\n\n- They had been appointed Additional Judges on 30 October 2024 for two years.\n- Additional Judges are appointed under **Article 224** for up to two years when work increases or arrears pile up.",
    category: "appointments",
    eventDate: "2026-09-23",
    sourceName: "LiveLaw",
    sourceUrl:
      "https://www.livelaw.in/high-court/kerala-high-court/supreme-court-collegium-recommends-making-5-additional-judges-of-kerala-high-court-permanent-551528",
    mcqs: [
      {
        q: "Additional Judges of a High Court are appointed under which Article, and for how long at most?",
        a: "Article 217, five years",
        b: "Article 224, two years",
        c: "Article 223, one year",
        d: "Article 124, two years",
        correct: "b",
        explanation:
          "Article 224 lets the President appoint Additional Judges for up to two years. In September 2026 the Collegium recommended five Kerala HC additional judges for permanent posts.",
      },
    ],
  },

  // ── National ──────────────────────────────────────────────────────
  {
    title: "Census 2027: first digital census, with online self-enumeration",
    summaryMd:
      "The first phase of **Census 2027**, **Houselisting and Housing Census**, ran from **1 April to 30 September 2026**, with each state taking a 30-day window (Kerala: July 2026).\n\n- It is India's **first digital census**: enumerators use mobile apps, and households could **self-enumerate online** for 15 days before the house visits.\n- The second phase, **population enumeration**, follows in February 2027, with **1 March 2027** as the reference date (1 October 2026 for snow-bound areas).\n- It will also record caste, for the first time since 1931.",
    category: "national",
    eventDate: "2026-04-01",
    sourceName: "The Wire",
    sourceUrl: "https://thewire.in/government/census-2027-house-listing-phase-scheduled-for-april-september-2026",
    mcqs: [
      {
        q: "What is the reference date for population enumeration in Census 2027 (for most of India)?",
        a: "1 January 2027",
        b: "1 March 2027",
        c: "1 April 2027",
        d: "1 October 2026",
        correct: "b",
        explanation:
          "The reference date is 00:00 hours on 1 March 2027; for snow-bound areas such as Ladakh it is 1 October 2026.",
      },
    ],
  },
  {
    title: "Cabinet approves ₹4,371 crore VISTAR scheme for statistics",
    summaryMd:
      "On **4 November 2026** the Union Cabinet approved **VISTAR**, a scheme to modernise India's statistical system, with an outlay of **₹4,371.10 crore** from **2026-27 to 2030-31**.\n\n- It is a **central sector scheme** run by the **Ministry of Statistics and Programme Implementation (MoSPI)**.\n- It funds the next **Economic Census**, help for states' statistical systems, and AI and digital tools for real-time data.",
    category: "economy",
    eventDate: "2026-11-04",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/cabinet-approves-over-rs-4371-crore-vistar-scheme-to-modernise-indias-statistical-system/",
    mcqs: [
      {
        q: "The VISTAR scheme approved by the Union Cabinet in November 2026 relates to:",
        a: "Rural road connectivity",
        b: "Modernising India's statistical system",
        c: "Expanding broadband in villages",
        d: "Space-based weather forecasting",
        correct: "b",
        explanation:
          "VISTAR (₹4,371.10 crore, 2026-27 to 2030-31) is a MoSPI scheme to modernise official statistics, including the Economic Census.",
      },
    ],
  },
  {
    title: "Jnanpith Award (60th) for Tamil poet R. Vairamuthu",
    summaryMd:
      "Tamil poet and lyricist **R. Vairamuthu** was named for the **60th Jnanpith Award** (for 2025), announced in **March 2026**.\n\n- He is only the **third Tamil writer** to receive it, after Akilan (1975) and D. Jayakanthan (2002), and the first honoured for Tamil poetry.\n- The award is given by the **Bharatiya Jnanpith**. The previous (59th) award went to Hindi writer Vinod Kumar Shukla.\n- Malayalam Jnanpith laureates include G. Sankara Kurup (the first, 1965), M.T. Vasudevan Nair and Akkitham.",
    category: "awards",
    eventDate: "2026-03-14",
    sourceName: "Drishti IAS",
    sourceUrl: "https://www.drishtiias.com/daily-updates/daily-news-analysis/60th-jnanpith-award",
    mcqs: [
      {
        q: "Who was named for the 60th Jnanpith Award in 2026?",
        a: "Vinod Kumar Shukla",
        b: "Gulzar",
        c: "R. Vairamuthu",
        d: "Damodar Mauzo",
        correct: "c",
        explanation:
          "Tamil poet R. Vairamuthu received the 60th Jnanpith (for 2025). Vinod Kumar Shukla received the 59th.",
      },
    ],
  },

  // ── Economy ───────────────────────────────────────────────────────
  {
    title: "RBI hikes repo rate by 50 bps to 6.00%",
    summaryMd:
      "The RBI's **Monetary Policy Committee (MPC)** raised the **policy repo rate by 50 basis points to 6.00%** on **4 December 2026**, after inflation went above the upper tolerance limit.\n\n- **SDF**: 5.75%; **MSF and Bank Rate**: 6.25%. Stance: 'calibrated tightening'.\n- FY 2026-27 GDP growth forecast raised to **7.5%**.\n- Governor: **Sanjay Malhotra**. The MPC has **6 members**; its inflation target is **4% ± 2%** (CPI).",
    category: "economy",
    eventDate: "2026-12-04",
    sourceName: "Reserve Bank of India",
    sourceUrl: "https://rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx?prid=64116",
    mcqs: [
      {
        q: "After the RBI MPC meeting of December 2026, the policy repo rate stands at:",
        a: "5.50%",
        b: "5.75%",
        c: "6.00%",
        d: "6.25%",
        correct: "c",
        explanation:
          "The repo rate was raised by 50 bps to 6.00%. The SDF is 5.75% and the MSF and Bank Rate are 6.25%.",
      },
      {
        q: "How many members does the RBI's Monetary Policy Committee have?",
        a: "4",
        b: "5",
        c: "6",
        d: "7",
        correct: "c",
        explanation:
          "The MPC has six members: three from the RBI (including the Governor, who chairs it) and three external members appointed by the Centre.",
      },
    ],
  },

  // ── International ─────────────────────────────────────────────────
  {
    title: "21st G20 Leaders' Summit held in Miami",
    summaryMd:
      "The **21st G20 Leaders' Summit** was held on **14–15 December 2026** at Doral, **Miami (USA)**, under the **US presidency**. It was the first G20 summit hosted by the US in 17 years.\n\n- Sessions covered economic growth and deregulation, energy supply, and new technologies.\n- **Prime Minister Narendra Modi** attended and spoke at all three sessions.\n- India held the G20 presidency in 2023 (New Delhi summit), when the **African Union** became a permanent member.",
    category: "international",
    eventDate: "2026-12-14",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/21st-g20-leaders-summit-begins-in-miami-under-us-presidency-with-theme-the-best-is-yet-to-come/",
    mcqs: [
      {
        q: "The 21st G20 Leaders' Summit (December 2026) was hosted in which city?",
        a: "Johannesburg",
        b: "Rio de Janeiro",
        c: "Miami",
        d: "New York",
        correct: "c",
        explanation:
          "The US hosted the 21st summit in Miami on 14–15 December 2026. Johannesburg hosted in 2025 and Rio de Janeiro in 2024.",
      },
    ],
  },
  {
    title: "India and EU conclude talks on joining Horizon Europe",
    summaryMd:
      "India and the **European Union** finished negotiations in **November 2026** on India's association with **Horizon Europe**, the EU's research and innovation programme worth about **€93.5 billion**.\n\n- Once the agreement is signed, Indian researchers, universities and companies can apply for Horizon Europe funding on the same terms as EU participants.\n- Association is expected from **January 2027**.",
    category: "international",
    eventDate: "2026-11-06",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/india-eu-conclude-talks-on-93-5-billion-euro-research-programme/",
    mcqs: [
      {
        q: "'Horizon Europe', which India agreed to join in November 2026, is a programme for:",
        a: "Visa-free travel",
        b: "Research and innovation funding",
        c: "Maritime security",
        d: "Renewable energy trading",
        correct: "b",
        explanation: "Horizon Europe is the EU's flagship research and innovation funding programme (about €93.5 billion).",
      },
    ],
  },
  {
    title: "Nobel Peace Prize 2026 to jurist Navi Pillay",
    summaryMd:
      "The **2026 Nobel Peace Prize** was awarded to South African jurist **Navanethem (Navi) Pillay** for promoting peace and international law. It was announced on **9 October 2026** and presented in **Oslo** on 10 December.\n\n- She defended anti-apartheid activists, then served as judge and President of the **International Criminal Tribunal for Rwanda**, as an **ICC** judge, and as **UN High Commissioner for Human Rights** (2008–2014).\n- Her Rwanda tribunal judgments helped establish that **rape can be an act of genocide**.",
    category: "awards",
    eventDate: "2026-10-09",
    sourceName: "NobelPrize.org",
    sourceUrl: "https://www.nobelprize.org/prizes/peace/2026/summary/",
    mcqs: [
      {
        q: "Who won the Nobel Peace Prize 2026?",
        a: "Navi Pillay",
        b: "Michelle Bachelet",
        c: "Fatou Bensouda",
        d: "María Corina Machado",
        correct: "a",
        explanation:
          "Navi Pillay, the South African jurist and former UN High Commissioner for Human Rights, won the 2026 Peace Prize. María Corina Machado won in 2025.",
      },
    ],
  },
  {
    title: "Nobel Prizes 2026: literature, science and economics",
    summaryMd:
      "Other **2026 Nobel laureates**:\n\n- **Literature**: **Anne Carson** (Canada), poet and classicist.\n- **Physics**: **Francis Halzen**, for the IceCube Neutrino Observatory at the South Pole and the discovery of high-energy neutrinos from space.\n- **Chemistry**: **Henri B. Kagan** and **Kenso Soai**, for non-linear effects and autocatalysis in asymmetric synthesis.\n- **Physiology or Medicine**: **Karl Deisseroth, Peter Hegemann and Georg Nagel**, for light-gated ion channels (**optogenetics**).\n- **Economic Sciences**: **Robert E. Hall** and **Michael Woodford**, for the microeconomic foundations of macroeconomic stabilisation.",
    category: "awards",
    eventDate: "2026-10-08",
    sourceName: "NobelPrize.org",
    sourceUrl: "https://www.nobelprize.org/all-nobel-prizes-2026/",
    mcqs: [
      {
        q: "Who won the Nobel Prize in Literature 2026?",
        a: "Han Kang",
        b: "Anne Carson",
        c: "Margaret Atwood",
        d: "László Krasznahorkai",
        correct: "b",
        explanation:
          "Canadian poet Anne Carson won the 2026 Literature prize. Han Kang won in 2024 and László Krasznahorkai in 2025.",
      },
      {
        q: "The Nobel Prize in Physiology or Medicine 2026 was awarded for work on:",
        a: "mRNA vaccines",
        b: "MicroRNA",
        c: "Optogenetics (light-gated ion channels)",
        d: "Peripheral immune tolerance",
        correct: "c",
        explanation:
          "Karl Deisseroth, Peter Hegemann and Georg Nagel won for light-gated ion channels, the basis of optogenetics.",
      },
    ],
  },
  {
    title: "Booker Prize 2026: M. John Harrison's 'The End of Everything'",
    summaryMd:
      "British author **M. John Harrison** won the **Booker Prize 2026** for ***The End of Everything***, announced in London on **9 November 2026**.\n\n- At 81 he is the **oldest winner**, and the **first science-fiction writer** to win the prize.\n- The judging panel was chaired by historian **Mary Beard**; the prize is **£50,000**.\n- The **International Booker Prize 2026** went to *Taiwan Travelogue* by Yáng Shuāng-zǐ, translated by Lin King.",
    category: "awards",
    eventDate: "2026-11-09",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/british-author-m-john-harrison-wins-booker-prize-2026-for-the-end-of-everything/",
    mcqs: [
      {
        q: "Which novel won the Booker Prize 2026?",
        a: "Taiwan Travelogue",
        b: "The End of Everything",
        c: "Heart Lamp",
        d: "Orbital",
        correct: "b",
        explanation:
          "M. John Harrison's The End of Everything won the 2026 Booker Prize. Taiwan Travelogue won the 2026 International Booker.",
      },
    ],
  },

  // ── Environment ───────────────────────────────────────────────────
  {
    title: "COP31 in Antalya ends without an 'Antalya Pact'",
    summaryMd:
      "The **31st UN Climate Change Conference (COP31)** was held in **Antalya, Türkiye** in **November 2026**, with **Australia** leading the negotiations under a special arrangement with Türkiye.\n\n- The headline cover decision, the 'Antalya Pact', was **not adopted** because countries disagreed over fossil fuels and climate finance.\n- Narrower decisions were reached on a just transition, adaptation and finance.\n- COP30 (2025) was held in **Belém, Brazil**.",
    category: "environment",
    eventDate: "2026-11-22",
    sourceName: "IISD",
    sourceUrl: "https://www.iisd.org/articles/statement/cop31-ends-without-antalya-pact-time-rebuild-trust",
    mcqs: [
      {
        q: "COP31 (2026) was held in which city?",
        a: "Belém",
        b: "Baku",
        c: "Antalya",
        d: "Adelaide",
        correct: "c",
        explanation:
          "COP31 took place in Antalya, Türkiye, with Australia leading the negotiations. COP30 was in Belém (2025) and COP29 in Baku (2024).",
      },
    ],
  },

  // ── Sports ────────────────────────────────────────────────────────
  {
    title: "Anuj Shrivatri becomes India's 100th chess Grandmaster",
    summaryMd:
      "**Anuj Shrivatri**, 22, became **India's 100th Grandmaster** on **8 November 2026** after winning the 7th ASEAN Plus Individual Open in the Philippines.\n\n- He is the **first GM from Madhya Pradesh**.\n- V.S. Rathanvel was India's 99th GM.\n- **Viswanathan Anand** became India's first Grandmaster in 1988.",
    category: "sports",
    eventDate: "2026-11-08",
    sourceName: "All India Radio News",
    sourceUrl: "https://newsonair.gov.in/pm-modi-congratulates-anuj-shrivatri-on-becoming-indias-100th-grandmaster/",
    mcqs: [
      {
        q: "Who became India's 100th chess Grandmaster in November 2026?",
        a: "V.S. Rathanvel",
        b: "Anuj Shrivatri",
        c: "Aswath S.",
        d: "Ethan Vaz",
        correct: "b",
        explanation:
          "Anuj Shrivatri of Madhya Pradesh became the 100th GM. V.S. Rathanvel was the 99th and Aswath S. the 98th.",
      },
    ],
  },
  {
    title: "Asian Games 2026: India finishes 4th with 85 medals",
    summaryMd:
      "At the **20th Asian Games** in **Aichi-Nagoya, Japan** (19 September – 4 October 2026), India won **85 medals: 21 gold, 27 silver and 37 bronze**, and finished **4th**.\n\n- **China** topped the table, followed by Japan and South Korea.\n- India's **women's hockey team** won gold, its first Asian Games title since 1982; **Lovlina Borgohain** won boxing gold.\n- India's best haul remains **106 medals** at Hangzhou (2022 Games, held in 2023).",
    category: "sports",
    eventDate: "2026-10-03",
    sourceName: "DD News",
    sourceUrl: "https://ddnews.gov.in/en/asian-games-2026-india-signs-off-with-85-medals-after-gold-rush-in-cricket-hockey-and-kabaddi/",
    mcqs: [
      {
        q: "How many medals did India win at the 2026 Asian Games in Aichi-Nagoya?",
        a: "106",
        b: "85",
        c: "70",
        d: "92",
        correct: "b",
        explanation:
          "India won 85 medals (21 gold, 27 silver, 37 bronze) and finished 4th. India's record of 106 came at Hangzhou.",
      },
    ],
  },
  {
    title: "Spain win the 2026 FIFA World Cup",
    summaryMd:
      "**Spain** beat **Argentina 1–0** after extra time in the **FIFA World Cup final** on **19 July 2026** at the New York New Jersey (MetLife) Stadium. **Ferran Torres** scored in the 106th minute.\n\n- It is Spain's **second** men's title (after **2010**).\n- Spain became the **first country to hold both the men's and women's World Cups** at the same time (women's: 2023).\n- The 2026 tournament, the first with **48 teams**, was co-hosted by the **USA, Canada and Mexico**.",
    category: "sports",
    eventDate: "2026-07-19",
    sourceName: "FIFA",
    sourceUrl: "https://inside.fifa.com/en/news/spain-crowned-world-cup-2026-champions-new-york-new-jersey",
    mcqs: [
      {
        q: "Which team did Spain defeat in the final of the 2026 FIFA World Cup?",
        a: "France",
        b: "Brazil",
        c: "Argentina",
        d: "England",
        correct: "c",
        explanation:
          "Spain beat Argentina 1–0 after extra time on 19 July 2026. The tournament was co-hosted by the USA, Canada and Mexico.",
      },
    ],
  },
];
