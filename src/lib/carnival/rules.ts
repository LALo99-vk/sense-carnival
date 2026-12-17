import type { SportId } from "./model";

/** Wording from the organiser's handbook, "Sense Sports Carnival 2026: Rules". Add nothing that is not in it.
 *  Cricket squad size is the organiser's later change (nominations sheet, 17 Dec): 7+1, not the handbook's 10 named / 8 play.
 *  Overs are also his later change (WhatsApp, 17 Dec): 8 a side, not the handbook's 6. */
export type Rule = [title: string, text: string];

export const GENERAL_RULES: Rule[] = [
  ["Draw", "Round 1 is house against house. After that, fixtures follow the bracket on the day. Losing semi-finalists play off for bronze."],
  ["Eligibility", "A player represents one house only. Fielding a player from another house forfeits that match."],
  ["Entries", "A player may play both their men's or women's doubles and mixed doubles in a sport, and may play more than one sport."],
  ["Reporting", "Report to your court or turf 10 minutes before your listed time. A team or pair not ready 5 minutes after being called loses by walkover."],
  ["Decisions", "The referee's or umpire's decision is final."],
];

const PAIRS: Rule = ["Pairs", "Men's doubles: two men. Women's doubles: two women. Mixed doubles: one man and one woman. A house may enter any number of pairs."];

export const SPORT_RULES: Record<SportId, Rule[]> = {
  cricket: [
    ["Matches", "Four matches: two semi-finals, the third-place match and the final."],
    ["Squad", "Squad size is 7+1. The captain confirms the playing side on CricHeroes with the match official before the toss."],
    ["Overs & time", "8 overs a side. 60 minutes per match: each innings is capped at 25 minutes, with a 5-minute break."],
    ["Ball & scoring", "Played with a green Vicky ball and scored on CricHeroes."],
    ["Bowling", "Maximum 2 overs per bowler. Round-arm bowling only; no throwing. Two bouncers allowed per over."],
    ["Batting", "No LBW. No runners: an injured batter retires not out and may return."],
    ["Extras", "Byes, overthrows, wides and no-balls all count as runs. A no-ball brings a free hit: the batter can be out only by run out, hitting the ball twice or obstructing the field."],
    ["Tie", "A tie goes to a Super Over."],
  ],
  badminton: [
    PAIRS,
    ["Scoring", "Every match, including the final, is 1 game to 21 points, rally scoring. Win by 2; at 29-29 the next point wins."],
    ["Serve", "Underarm, below the waist, diagonally into the opponent's service box."],
  ],
  "table-tennis": [
    PAIRS,
    ["Scoring", "Matches are best of 3 games, each to 11 points, win by 2. Serve passes every 2 points, and every point from 10-10."],
    ["Serve", "Ball rests on an open palm and is tossed at least 16 cm, struck from behind the end line. In doubles, serve from the right half diagonally into the opponent's right half."],
    ["Doubles order", "Partners hit alternately during a rally. A serve that clips the net and lands correctly is a let and is replayed."],
  ],
  pickleball: [
    PAIRS,
    ["Games", "Games to 11, win by 2. Finals to 15, win by 2."],
    ["Serving", "Underhand, paddle moving upward, contact below the waist; a drop serve is also allowed. Both feet stay behind the baseline until the ball is struck. The serve goes diagonally and must land past the kitchen line. One attempt only."],
    ["Two-bounce rule", "The return of serve must bounce, and the next shot must also bounce. After that, players may volley."],
    ["The kitchen", "No volleying while standing in the kitchen (the 7-foot zone by the net), or if your momentum carries you into it after a volley. You may enter the kitchen to play a ball that has bounced."],
    ["Scoring", "Only the serving team scores; winning a rally as the receiving team wins the serve. The score is called as serving score, receiving score, server number; each game starts at 0-0-2."],
  ],
};
