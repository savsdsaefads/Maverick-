import axios from 'axios';
import { EmbedBuilder, MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { checkRateLimit } from '../../utils/rateLimiter.js';
import { logger } from '../../utils/logger.js';

const COLORS = {
  success: 0x57f287,
  error: 0xed4245,
  warning: 0xfee75c,
};

const ROBLOX_USERNAME_PATTERN = /^[A-Za-z0-9_]{3,20}$/;
const REQUEST_TIMEOUT_MS = 8000;

function respond(interaction, color, title, description) {
  return interaction.editReply({
    embeds: [new EmbedBuilder().setColor(color).setTitle(title).setDescription(description)],
  });
}

async function findRobloxUser(username) {
  const response = await axios.post(
    'https://users.roblox.com/v1/usernames/users',
    { usernames: [username], excludeBannedUsers: true },
    { timeout: REQUEST_TIMEOUT_MS },
  );
  return response.data?.data?.[0] ?? null;
}

async function findGroupMembership(userId, groupId) {
  const response = await axios.get(
    `https://groups.roblox.com/v1/users/${userId}/groups/roles`,
    { timeout: REQUEST_TIMEOUT_MS },
  );
  const memberships = response.data?.data ?? [];
  return memberships.find((entry) => String(entry?.group?.id) === String(groupId)) ?? null;
}

async function removeUnverifiedRole(member) {
  const unverifiedRoleId = (process.env.UNVERIFIED_ROLE_ID || '').trim();
  if (!/^\d+$/.test(unverifiedRoleId)) return;
  if (!member.roles.cache.has(unverifiedRoleId)) return;

  try {
    await member.roles.remove(unverifiedRoleId, 'Roblox group verification');
  } catch (error) {
    logger.warn('Could not remove the unverified role', {
      error: error.message,
      roleId: unverifiedRoleId,
      guildId: member.guild.id,
    });
  }
}

const verifyRobloxHandler = {
  name: 'verify_roblox',
  async execute(interaction, client) {
    if (!interaction.inGuild()) return;

    const deferred = await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
    if (!deferred) return;

    try {
      const allowed = await checkRateLimit(`${interaction.user.id}:verify_roblox`, 5, 60000);
      if (!allowed) {
        await respond(
          interaction,
          COLORS.warning,
          'Slow down',
          'You are pressing Verify too quickly. Please wait a minute and try again.',
        );
        return;
      }

      const groupId = (process.env.ROBLOX_GROUP_ID || '').trim();
      const roleId = (process.env.VERIFIED_ROLE_ID || '').trim();
      if (!/^\d+$/.test(groupId) || !/^\d+$/.test(roleId)) {
        logger.error('Roblox verification is missing ROBLOX_GROUP_ID or VERIFIED_ROLE_ID');
        await respond(
          interaction,
          COLORS.error,
          'Verification is not set up',
          'An admin still needs to finish setting up verification. Please let a staff member know.',
        );
        return;
      }

      const role =
        interaction.guild.roles.cache.get(roleId) ??
        (await interaction.guild.roles.fetch(roleId).catch(() => null));
      if (!role) {
        logger.error('Verified role not found', { roleId, guildId: interaction.guildId });
        await respond(
          interaction,
          COLORS.error,
          'Verified role not found',
          'The verified role could not be found. Please let a staff member know.',
        );
        return;
      }

      if (!role.editable) {
        logger.error('Bot cannot assign the verified role', { roleId, guildId: interaction.guildId });
        await respond(
          interaction,
          COLORS.error,
          'I cannot give that role',
          'I am not allowed to hand out the verified role yet. Please ask an admin to move my role above it.',
        );
        return;
      }

      const member = await interaction.guild.members.fetch(interaction.user.id);

      if (member.roles.cache.has(roleId)) {
        await removeUnverifiedRole(member);
        await respond(interaction, COLORS.success, 'Already verified', 'You are already verified. Nothing more to do!');
        return;
      }

      const nickname = member.nickname?.trim();
      if (!nickname) {
        await respond(
          interaction,
          COLORS.warning,
          'Nickname not set',
          'Your server nickname has not been set yet. Ask a recruiter to set it to your exact Roblox username, then press **Verify** again.',
        );
        return;
      }

      if (!ROBLOX_USERNAME_PATTERN.test(nickname)) {
        await respond(
          interaction,
          COLORS.warning,
          'Nickname does not look right',
          `Your nickname is **${nickname}**, which is not a valid Roblox username. It must be exactly your Roblox username with no spaces, tags or extra characters. Ask a recruiter to fix it, then try again.`,
        );
        return;
      }

      const robloxUser = await findRobloxUser(nickname);
      if (!robloxUser) {
        await respond(
          interaction,
          COLORS.error,
          'Roblox account not found',
          `I could not find a Roblox account named **${nickname}**. Your nickname must match your Roblox **username**, not your display name. Ask a recruiter to check it.`,
        );
        return;
      }

      const membership = await findGroupMembership(robloxUser.id, groupId);
      if (!membership) {
        await respond(
          interaction,
          COLORS.warning,
          'Not in the group yet',
          `**${robloxUser.name}** is not in our Roblox group yet. Press **Join Group**, join, wait until you are accepted, then press **Verify** again.`,
        );
        return;
      }

      await member.roles.add(role, 'Roblox group verification');
      await removeUnverifiedRole(member);

      logger.info('Roblox verification succeeded', {
        guildId: interaction.guildId,
        discordUserId: interaction.user.id,
        robloxUserId: robloxUser.id,
      });

      const rankText = membership.role?.name ? `\nGroup rank: **${membership.role.name}**` : '';
      await respond(
        interaction,
        COLORS.success,
        'You are verified!',
        `Welcome, **${robloxUser.name}**! You now have the verified role.${rankText}`,
      );
    } catch (error) {
      const status = error?.response?.status;
      logger.error('Roblox verification failed', {
        error: error.message,
        status,
        discordUserId: interaction.user.id,
        guildId: interaction.guildId,
      });

      let message = 'Something went wrong while verifying you. Please try again in a moment.';
      if (status === 429) {
        message = 'Roblox is busy right now. Please wait a minute and try again.';
      } else if (error?.code === 'ECONNABORTED') {
        message = 'Roblox took too long to respond. Please try again.';
      } else if (error?.code === 50013) {
        message = 'I do not have permission to give you the verified role. Please let a staff member know.';
      }

      await respond(interaction, COLORS.error, 'Verification failed', message).catch(() => {});
    }
  },
};

export default verifyRobloxHandler;
