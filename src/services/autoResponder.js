import { existsSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { AttachmentBuilder } from 'discord.js';
import { autoResponseSettings, autoResponseRules } from '../config/autoResponses.js';
import { logger } from '../utils/logger.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ASSETS_DIR = join(__dirname, '../assets');
const DEFAULT_COOLDOWN_SECONDS = 30;

const lastTriggered = new Map();

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchesTrigger(content, trigger, mode) {
  if (!trigger) return false;

  const text = content.toLowerCase();
  const word = trigger.toLowerCase();

  if (mode === 'exact') {
    return text.trim().replace(/[.!?\s]+$/u, '') === word;
  }

  if (mode === 'contains') {
    return text.includes(word);
  }

  const boundary = '[^\\p{L}\\p{N}]';
  const pattern = new RegExp(`(^|${boundary})${escapeRegex(word)}(${boundary}|$)`, 'iu');
  return pattern.test(text);
}

function buildPayload(rule) {
  const payload = {
    allowedMentions: { parse: [], repliedUser: false },
  };

  if (rule.reply) {
    payload.content = rule.reply;
  }

  if (rule.image) {
    const filePath = join(ASSETS_DIR, rule.image);
    if (existsSync(filePath)) {
      payload.files = [new AttachmentBuilder(filePath, { name: rule.image })];
    } else {
      logger.warn(`Auto-response image not found in src/assets: ${rule.image}`);
    }
  }

  if (!payload.content && !payload.files) {
    return null;
  }

  return payload;
}

export async function handleAutoResponses(message) {
  try {
    if (!autoResponseSettings.enabled) return;
    if (!message.content || message.author.bot) return;
    if (autoResponseSettings.ignoredChannelIds.includes(message.channel.id)) return;

    const now = Date.now();

    for (const rule of autoResponseRules) {
      if (!Array.isArray(rule.triggers)) continue;

      const mode = rule.match || 'word';
      const hit = rule.triggers.some((trigger) => matchesTrigger(message.content, trigger, mode));
      if (!hit) continue;

      const cooldownMs = (rule.cooldownSeconds ?? DEFAULT_COOLDOWN_SECONDS) * 1000;
      const cooldownKey = `${message.channel.id}:${rule.name}`;
      if (now - (lastTriggered.get(cooldownKey) || 0) < cooldownMs) continue;

      const chance = rule.chance ?? 100;
      if (Math.random() * 100 >= chance) continue;

      const payload = buildPayload(rule);
      if (!payload) continue;

      lastTriggered.set(cooldownKey, now);
      await message.reply(payload);
      return;
    }
  } catch (error) {
    logger.warn('Auto-response failed', {
      error: error.message,
      guildId: message.guild?.id,
      channelId: message.channel?.id,
    });
  }
}
