/**
 * ALL reader-visible copy lives here, in one file, for the editor to revise.
 * House rules (do not break when editing):
 *  - No em-dashes or en-dashes anywhere. Use periods, commas, or hyphens.
 *  - Plain, factual, unsentimental. State what happened; never dramatize a death.
 *  - Daily figures must match the dataset (run `npm run analyze` to see the table).
 */

export const site = {

  title: "Thirty Six Days of July",
  deck: "The uprising of July 2024, told through the 1,522 deaths recorded between 16 July and 5 August.",
};

export const hero = {
  heading: "Thirty Six Days of July",
  paragraphs: [
    "In July 2024, university students began gathering against a reinstated quota system that reserved government jobs for the descendants of freedom fighters. For two weeks they marched, blocked highways and held their campuses, and no one died.",
    "On 16 July, the state opened fire. What followed was the deadliest stretch of political violence in Bangladesh since independence: a nationwide internet blackout, a shoot-on-sight curfew, and a movement that refused to turn the calendar page until the government fell. The days were counted as July: 32 July, 33 July, to 36 July, the day Sheikh Hasina fled.",
    "This is the record of those days, told through 1,522 deaths documented by the Armed Conflict Location and Event Data Project, and through the faces of the martyrs.",
  ],

  preparing: "Preparing the record",
};

/** One short card per day. Fable drafted these; the editor owns them. */
export const days: Record<number, { date: string; text: string }> = {
  16: {
    date: "16 July 2024",
    text: "The first deaths. Six protesters are killed as police and ruling party activists attack demonstrations in Dhaka, Chattogram and Rangpur.",
  },
  17: {
    date: "17 July 2024",
    text: "Fourteen more are killed as the violence spreads. On campuses, students hold funeral prayers for the dead.",
  },
  18: {
    date: "18 July 2024",
    text: "The movement calls a complete shutdown. Private universities erupt. One hundred people are killed in a single day, and the toll is no longer countable on two hands. That evening, the government shuts down the internet across the country.",
  },
  19: {
    date: "19 July 2024",
    text: "The bloodiest day of the month so far. Three hundred and three people are killed. The country goes into a blackout with law enforcement agencies start knocking on the doors of the students and anyone supporting the movement both online and offline.",
  },
  20: {
    date: "20 July 2024",
    text: "A national curfew begins with shoot-on-sight orders and the army on the streets. One hundred and seven people are killed.",
  },
  21: {
    date: "21 July 2024",
    text: "The Supreme Court scales the quota back, but the crackdown does not stop. Fifty five people are killed.",
  },
  // 22-28 are covered by the interlude card (see `lull` below).
  29: {
    date: "29 July 2024",
    text: "Fragments of news begin to escape the blackout. Three deaths are verified on this day.",
  },
  31: {
    date: "30 and 31 July 2024",
    text: "Connectivity returns in pieces, and with it the counting. Thirteen more deaths are confirmed.",
  },
  32: {
    date: "1 August 2024",
    text: "The calendar said August. The streets refused to turn the page, and the movement kept counting: this was 32 July. Two people are killed.",
  },
  33: {
    date: "2 August 2024",
    text: "Mass protests return in every major city. Twenty people are killed.",
  },
  34: {
    date: "3 August 2024",
    text: "The demands collapse into a single point: the government must go. Fifty five people are killed.",
  },
  35: {
    date: "4 August 2024",
    text: "The deadliest day yet. Three hundred and twenty eight people are killed across the country.",
  },
  36: {
    date: "5 August 2024 until midnight",
    text: "Crowds march on the capital from every direction. Sheikh Hasina resigns and flees the country. Five hundred and sixteen people are killed on the day the government falls.",
  },
};

export const lull = {
  date: "22 to 28 July 2024",
  text: "Here the record goes quiet, but the killing did not. Under curfew, a nationwide internet blackout and heavy pressure on the press, deaths in these seven days could not be reported or verified. The silence in the data is itself part of the story.",
};

export const climax = {
  line: "Between 16 July and 5 August (midnight) 2024, at least 1,522 people were killed according to ACLED.",
  invitation: "Explore the record. Every incident, every place.",
};

export const counterLabel = "killed";

export const methodology = {
  heading: "About this record",
  paragraphs: [
    "This page shows 1,522 deaths recorded by the Armed Conflict Location and Event Data (ACLED) between 16 July and 5 August (midnight) 2024. The true toll is likely higher. For seven days under curfew and a nationwide internet shutdown, deaths could not be reported or verified, and they are absent from the data.",

    "Locations shown on the map are the recorded places of death.",
  ],
  credit: "ARMED CONFLICT LOCATION AND EVENT DATA (ACLED)",
};
