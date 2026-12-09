import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  CheckboxBuilder,
  CheckboxGroupBuilder,
  ContainerBuilder,
  LabelBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  ModalBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
} from 'discord.js';
import { InteractionHelper } from '../utils/interactionHelper.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, '../assets');

// ---------- Things you may want to edit ----------
const BACKUP_ROLE_ID = process.env.BACKUP_PING_ROLE_ID || '1527707942206308394';
const COOLDOWN_SECONDS = 450; // 7 minutes 30 seconds

const PANIC_DESCRIPTION =
  'Use this when you are outnumbered by competitive players and need help right now. It pings the Backup Ping role and posts your reason and server so players can join you.';
const SILENT_DESCRIPTION =
  'Use this when you want backup without pinging anyone. It posts a quiet alert in this channel, so players who are watching can still see it and join you.';

const TUTORIAL_IMAGES = [
  { file: 'redalert-step1.png', alt: 'Step 1: how to find the experience invite link' },
  { file: 'redalert-step2.png', alt: 'Step 2: how to copy the experience invite link' },
];
// -------------------------------------------------

export const IDS = {
  panicButton: 'redalert_panic',
  silentButton: 'redalert_silent',
  concludeButton: 'redalert_conclude',
  panicModal: 'redalert_panic_modal',
  silentModal: 'redalert_silent_modal',
};

const TEAM_LABELS = {
  law_enforcement: 'Law Enforcement',
  criminal: 'Criminal',
};

const ALLOWED_LINK_HOSTS = ['roblox.com', 'ro.blox.com'];

// ---------- Cooldown (resets if the bot restarts) ----------
const cooldowns = new Map();

export function getCooldownEnd(guildId, userId) {
  const key = `${guildId}:${userId}`;
  const end = cooldowns.get(key);
  if (!end) return 0;
  if (end <= Date.now()) {
    cooldowns.delete(key);
    return 0;
  }
  return end;
}

export function startCooldown(guildId, userId) {
  const end = Date.now() + COOLDOWN_SECONDS * 1000;
  cooldowns.set(`${guildId}:${userId}`, end);
  return end;
}

export function cooldownMessage(endMs) {
  return `⏳ You are on cooldown. You can use the Red Alert panel again <t:${Math.ceil(endMs / 1000)}:R>.`;
}

// ---------- The panel ----------
function divider() {
  return new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small);
}

function buildPanelMessage() {
  const images = TUTORIAL_IMAGES.filter((image) => existsSync(join(ASSETS_DIR, image.file)));
  const missingImages = TUTORIAL_IMAGES.filter((image) => !images.includes(image)).map((image) => image.file);

  const container = new ContainerBuilder()
    .setAccentColor(0xed4245)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        "# Maverick's Red Alert\n-# ⚠️ Continuous misuse **will** result in demerit(s).",
      ),
    )
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`**Panic Button**\n${PANIC_DESCRIPTION}`))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(`**Silent Panic Button**\n${SILENT_DESCRIPTION}`))
    .addSeparatorComponents(divider())
    .addTextDisplayComponents(new TextDisplayBuilder().setContent('**How to find experience invite link**'));

  if (images.length > 0) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        images.map((image) =>
          new MediaGalleryItemBuilder().setURL(`attachment://${image.file}`).setDescription(image.alt),
        ),
      ),
    );
  }

  container
    .addSeparatorComponents(new SeparatorBuilder().setDivider(false).setSpacing(SeparatorSpacingSize.Small))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(IDS.panicButton)
          .setLabel('Panic')
          .setEmoji('🚨')
          .setStyle(ButtonStyle.Danger),
        new ButtonBuilder()
          .setCustomId(IDS.silentButton)
          .setLabel('Silent Panic')
          .setEmoji('🔕')
          .setStyle(ButtonStyle.Primary),
      ),
    );

  return {
    missingImages,
    payload: {
      components: [container],
      files: images.map((image) => new AttachmentBuilder(join(ASSETS_DIR, image.file), { name: image.file })),
      flags: MessageFlags.IsComponentsV2,
      allowedMentions: { parse: [] },
    },
  };
}

export async function postRedAlertPanel(interaction) {
  const { payload, missingImages } = buildPanelMessage();

  try {
    await interaction.channel.send(payload);
  } catch (error) {
    logger.error('Red Alert: failed to post panel', { error: error.message, guildId: interaction.guildId });
    await InteractionHelper.safeEditReply(interaction, {
      content: '❌ I could not post the panel here. Make sure I can **Send Messages** and **Attach Files** in this channel.',
    });
    return;
  }

  const warning =
    missingImages.length > 0
      ? `\n⚠️ These images were not found in src/assets, so they were left out: ${missingImages.join(', ')}`
      : '';
  await InteractionHelper.safeEditReply(interaction, { content: `✅ Red Alert panel posted.${warning}` });
}

// ---------- The form ----------
export function buildBackupModal(silent) {
  const reason = new TextInputBuilder()
    .setCustomId('reason')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('e.g. Enemy Clan Tag')
    .setRequired(true)
    .setMaxLength(150);

  const server = new TextInputBuilder()
    .setCustomId('server')
    .setStyle(TextInputStyle.Short)
    .setPlaceholder('e.g. Tier 1 Server 2')
    .setRequired(true)
    .setMaxLength(300);

  const teams = new CheckboxGroupBuilder()
    .setCustomId('teams')
    .setOptions([
      { label: 'Law Enforcement', value: 'law_enforcement' },
      { label: 'Criminal', value: 'criminal' },
    ])
    .setMinValues(1)
    .setMaxValues(2)
    .setRequired(true);

  const linkProvided = new CheckboxBuilder().setCustomId('link_provided').setDefault(false);

  return new ModalBuilder()
    .setCustomId(silent ? IDS.silentModal : IDS.panicModal)
    .setTitle(silent ? 'Request Silent Backup' : 'Request Backup')
    .addLabelComponents(
      new LabelBuilder().setLabel('Reason for Backup?').setTextInputComponent(reason),
      new LabelBuilder()
        .setLabel('What server are you in?')
        .setDescription('In a public server? Enter the Experience Invite Link.')
        .setTextInputComponent(server),
      new LabelBuilder().setLabel('Which team(s) are you requesting?').setCheckboxGroupComponent(teams),
      new LabelBuilder()
        .setLabel('Server Invite Link provided')
        .setDescription('Tick this if your server answer is an invite link.')
        .setCheckboxComponent(linkProvided),
    );
}

// ---------- The alert message ----------
export function parseRobloxLink(input) {
  let text = (input || '').trim();
  if (!text || /\s/.test(text)) return null;
  if (!/^https?:\/\//i.test(text)) text = `https://${text}`;

  let url;
  try {
    url = new URL(text);
  } catch {
    return null;
  }

  const host = url.hostname.toLowerCase();
  const allowed = ALLOWED_LINK_HOSTS.some((allowedHost) => host === allowedHost || host.endsWith(`.${allowedHost}`));
  if (!allowed) return null;

  url.protocol = 'https:';
  return url.toString().replace(/\(/g, '%28').replace(/\)/g, '%29');
}

function clean(text) {
  return String(text)
    .replace(/[\r\n]+/g, ' ')
    .replace(/([\\`*_~|>#[\]()])/g, '\\$1')
    .trim();
}

export function buildAlertMessage({ userId, reason, server, teams, link, silent }) {
  const teamText = teams.map((team) => TEAM_LABELS[team]).filter(Boolean).join(', ') || 'Not specified';

  const lines = [];
  if (!silent) lines.push(`<@&${BACKUP_ROLE_ID}>`);
  lines.push(
    silent
      ? `<@${userId}> has requested assistance`
      : `<@${userId}> has requested **immediate assistance!**`,
  );
  lines.push(`**Reason for Backup:** ${clean(reason)}`);
  lines.push(`**Teams needed:** ${teamText}`);
  lines.push(link ? `Join them [here](${link})` : `**Server:** ${clean(server)}`);

  const row = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(IDS.concludeButton)
      .setLabel('Conclude')
      .setEmoji('✅')
      .setStyle(ButtonStyle.Secondary),
  );

  return {
    content: lines.join('\n'),
    components: [row],
    allowedMentions: silent ? { parse: [] } : { parse: [], roles: [BACKUP_ROLE_ID] },
    flags: silent
      ? MessageFlags.SuppressEmbeds | MessageFlags.SuppressNotifications
      : MessageFlags.SuppressEmbeds,
  };
}
