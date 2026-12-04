import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SlashCommandBuilder,
} from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { logger } from '../../utils/logger.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';

export default {
  data: new SlashCommandBuilder()
    .setName('verifypanel')
    .setDescription('Post the Roblox group verification panel in this channel')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  category: 'Core',

  async execute(interaction, config, client) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await replyUserError(interaction, {
        type: ErrorTypes.PERMISSION,
        message: 'You need the **Manage Server** permission to post the verification panel.',
      });
      return;
    }

    const deferred = await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
    if (!deferred) {
      return;
    }

    const groupId = (process.env.ROBLOX_GROUP_ID || '').trim();
    if (!/^\d+$/.test(groupId)) {
      await InteractionHelper.safeEditReply(interaction, {
        content: '⚠️ The `ROBLOX_GROUP_ID` variable is missing or is not a number. Add it in Railway, then try again.',
      });
      return;
    }

    const embed = new EmbedBuilder()
      .setColor(0x5865f2)
      .setTitle('Roblox Verification')
      .setDescription(
        [
          'Follow these steps to get verified:',
          '',
          '**1.** Join our Roblox group with the **Join Group** button.',
          '**2.** Make sure your server nickname is exactly your Roblox username.',
          '**3.** Press **Verify** and the bot will check that you are in the group.',
        ].join('\n'),
      );

    const row = new ActionRowBuilder().addComponents(
      new ButtonBuilder()
        .setCustomId('verify_roblox')
        .setLabel('Verify')
        .setStyle(ButtonStyle.Success),
      new ButtonBuilder()
        .setLabel('Join Group')
        .setStyle(ButtonStyle.Link)
        .setURL(`https://www.roblox.com/communities/${groupId}`),
    );

    try {
      await interaction.channel.send({ embeds: [embed], components: [row] });
    } catch (error) {
      logger.error('Failed to post verification panel', {
        error: error.message,
        guildId: interaction.guildId,
      });
      await InteractionHelper.safeEditReply(interaction, {
        content: '❌ I could not post the panel here. Make sure I can **Send Messages** and **Embed Links** in this channel.',
      });
      return;
    }

    await InteractionHelper.safeEditReply(interaction, {
      content: '✅ Verification panel posted.',
    });
  },
};
