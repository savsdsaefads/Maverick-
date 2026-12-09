import { MessageFlags, PermissionFlagsBits, SlashCommandBuilder } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { replyUserError, ErrorTypes } from '../../utils/errorHandler.js';
import { postRedAlertPanel } from '../../services/redAlert.js';

export default {
  data: new SlashCommandBuilder()
    .setName('redalertpanel')
    .setDescription("Post the Maverick's Red Alert panel in this channel")
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .setDMPermission(false),
  category: 'Core',

  async execute(interaction) {
    if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
      await replyUserError(interaction, {
        type: ErrorTypes.PERMISSION,
        message: 'You need the **Manage Server** permission to post panels.',
      });
      return;
    }

    const deferred = await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
    if (!deferred) {
      return;
    }

    await postRedAlertPanel(interaction);
  },
};
