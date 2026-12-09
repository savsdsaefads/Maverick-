import { MessageFlags } from 'discord.js';
import { InteractionHelper } from '../../utils/interactionHelper.js';
import { logger } from '../../utils/logger.js';
import {
  IDS,
  buildAlertMessage,
  cooldownMessage,
  getCooldownEnd,
  parseRobloxLink,
  startCooldown,
} from '../../services/redAlert.js';

function createSubmitHandler(name, silent) {
  return {
    name,
    async execute(interaction) {
      try {
        if (!interaction.inGuild()) return;

        const deferred = await InteractionHelper.safeDefer(interaction, { flags: MessageFlags.Ephemeral });
        if (!deferred) return;

        const cooldownEnd = getCooldownEnd(interaction.guildId, interaction.user.id);
        if (cooldownEnd) {
          await interaction.editReply({ content: cooldownMessage(cooldownEnd) });
          return;
        }

        const reason = interaction.fields.getTextInputValue('reason').trim();
        const server = interaction.fields.getTextInputValue('server').trim();
        const teams = interaction.fields.getCheckboxGroup('teams');
        const linkTicked = interaction.fields.getCheckbox('link_provided');

        if (!reason || !server) {
          await interaction.editReply({ content: '❌ Please fill in both the reason and the server, then try again.' });
          return;
        }

        const link = parseRobloxLink(server);
        if (linkTicked && !link) {
          await interaction.editReply({
            content:
              '❌ You ticked **Server Invite Link provided**, but I could not find a valid Roblox link in your server answer. Please press the button and try again.',
          });
          return;
        }

        await interaction.channel.send(
          buildAlertMessage({ userId: interaction.user.id, reason, server, teams, link, silent }),
        );

        const end = startCooldown(interaction.guildId, interaction.user.id);
        await interaction.editReply({
          content: `✅ Your ${silent ? 'silent ' : ''}alert has been sent. You can use the panel again <t:${Math.ceil(end / 1000)}:R>.`,
        });
      } catch (error) {
        logger.error('Red Alert: failed to send alert', { error: error.message, guildId: interaction.guildId });
        await interaction
          .editReply({ content: '❌ Something went wrong and your alert was not sent. Please try again.' })
          .catch(() => {});
      }
    },
  };
}

export default [
  createSubmitHandler(IDS.panicModal, false),
  createSubmitHandler(IDS.silentModal, true),
];
