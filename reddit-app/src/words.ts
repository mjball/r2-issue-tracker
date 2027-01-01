// Everything the app says on Reddit, in one place.
import { NAME, type Guess } from './rules.js';

const facts = (g: Guess) => [
  `* Issue: ${g.issue}`,
  `* Your state: ${g.state || 'not found in your post'}`,
  ...(g.center ? [`* Delivery center: ${g.center}`] : []),
].join('\n');
const MENU = `open the ⋯ menu on your post and choose **Add my post to ${NAME}**`; // same words as in devvit.json
const FOOT = `\n\n^(I am a bot. ${NAME} is an unofficial, non-commercial site. It is not run by Rivian, Reddit or this community’s moderators.)`;

export const invited = (g: Guess) => `It sounds like something went wrong with your R2. Would you like it counted in **${NAME}**, a public R2 issue tracker? Nothing has been added.

If you say yes, it will publish a link to this post, its date, and:

${facts(g)}

It will not copy your text, photos or username.

* Reply **yes** to add it${g.state ? '' : ', with your state if you like, for example **yes CO**'}.
* Reply **no** and I won’t add it.
* To correct these details first, ${MENU}.

You can remove it at any time. Deleting your post removes it too.${FOOT}`;

export const added = (g: Guess) => `Thank you. This post is now listed for **${NAME}** with a link, its date, and:

${facts(g)}

* To remove it, reply **remove** to this comment, or delete your post.
* To change the details, ${MENU}.${g.state ? '' : '\n* To add your state, reply with it, for example **yes CO**.'}${FOOT}`;

export const declined = () => `Understood. Nothing from this post was added. If you change your mind, ${MENU}.${FOOT}`;
export const removed = () => `Done. This post is no longer listed for **${NAME}**. The public site catches up at its next daily update.${FOOT}`;
export const expired = () => `My question has expired, so nothing was added. To add your post, ${MENU}.${FOOT}`;
