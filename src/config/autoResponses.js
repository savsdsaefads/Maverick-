// Auto-response rules. Edit this file to add, change or remove funny replies.
//
// triggers        : words or phrases that set the rule off (not case sensitive)
// match           : 'word'     = must appear as its own word (recommended)
//                   'contains' = can appear anywhere, even inside other words
//                   'exact'    = the whole message must be only the trigger
// reply           : text the bot sends (optional if you use an image)
// image           : a file name from the src/assets folder (optional)
// chance          : 1-100, the % chance the bot responds (optional, default 100)
// cooldownSeconds : wait time before this rule can fire again in the same channel (optional, default 30)

export const autoResponseSettings = {
  enabled: true,
  // Channel IDs where the bot should never auto-reply, for example ['123456789012345678']
  ignoredChannelIds: [],
};

export const autoResponseRules = [
  {
    name: 'stfu',
    triggers: ['stfu', 'sybau', 'gtfo', 'syfm'],
    match: 'word',
    reply: 'You should.',
  },  
  {
    name: 'flamingo',
    triggers: ['clark', 'flaming', 'notdatdeep', 'jason', 'flamingo'],
    match: 'word',
    reply: 'flamingoboy mentioned',
  },
  {
    name: 'uno-reverse',
    triggers: ['gay', 'ed', 'ez', 'skill issue'],
    match: 'word',
    image: 'uno-reverse.png',
  },
  ];
