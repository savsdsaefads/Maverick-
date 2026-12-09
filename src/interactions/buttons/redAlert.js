import { MessageFlags } from 'discord.js';
import { logger } from '../../utils/logger.js';
import { IDS, buildBackupModal, getCooldownEnd, cooldownMessage } from '../../services/redAlert.js';

function createOpenFormHandler(name, silent) {
  return {
    name,
    async execute(interaction) {
      try {
        if (!interaction.inGuild()) return;

        const cooldownEnd = getCooldownEnd(interaction.guildId, interaction.user.id);
        if (cooldownEnd) {
          await interaction.reply({ content: cooldownMessage(cooldownEnd), flags: MessageFlags.Ephemeral });
          return;
        }

        await interaction.showModal(buildBackupModal(silent));
      } catch (error) {
        logger.error('Red Alert: could not open form', { error: error.message, guildId: interaction.guildId });
        if (!interaction.replied && !interaction.deferred) {
          await interaction
            .reply({ content: '❌ Could not open the form. Please try again.', flags: MessageFlags.Ephemeral })
            .catch(() => {});
        }
      }
    },
  };
}

const concludeHandler = {
  name: IDS.concludeButton,
  async execute(interaction) {
    try {
      // The first user mention in the alert message is the person who asked for backup.
      const creatorId = interaction.message.content.match(/<@!?(\d+)>/)?.[1];

      if (!creatorId || interaction.user.id !== creatorId) {
        await interaction.reply({
          content: '❌ Only the person who requested backup can conclude this alert.',
          flags: MessageFlags.Ephemeral,
        });
        return;
      }

      await interaction.deferUpdate();
      await interaction.message.delete();
    } catch (error) {
      logger.error('Red Alert: could not conclude alert', { error: error.message, guildId: interaction.guildId });
    }
  },
};

export default [
  createOpenFormHandler(IDS.panicButton, false),
  createOpenFormHandler(IDS.silentButton, true),
  concludeHandler,
];
