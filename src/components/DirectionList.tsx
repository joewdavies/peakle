import { Box, Flex, Text } from '@mantine/core';
import {
  DirectionArrow,
  glyphs,
  useLanguage,
  type GuessView,
} from '@joewdavies/minigame-kit';
import { useEffect } from 'react';

type Slot = Pick<GuessView, 'name' | 'direction' | 'correct'>;

const COLUMNS = '60fr 40fr';
const CELL = {
  height: 30,
  display: 'flex',
  alignItems: 'center',
  justifyContent: 'center',
  padding: '0 10px',
  minWidth: 0,
  boxSizing: 'border-box' as const,
};

/**
 * One row per guess, showing only the direction to the summit. The kit's own
 * list also shows distance and proximity, which made the game too easy.
 */
export function DirectionList({
  slots,
  gameStatus,
  endRevealDone,
  onFinalRevealDone,
}: {
  slots: (Slot | null)[];
  gameStatus: string;
  endRevealDone: boolean;
  onFinalRevealDone: () => void;
}) {
  const { t } = useLanguage();
  const over = gameStatus !== 'playing';

  // The kit's list ends the game once its reveal bar has filled. There is no
  // bar here, so end it after a short beat.
  useEffect(() => {
    if (!over || endRevealDone) return;
    const timer = setTimeout(onFinalRevealDone, 400);
    return () => clearTimeout(timer);
  }, [over, endRevealDone, onFinalRevealDone]);

  return (
    <Flex direction="column" gap={6} w="100%">
      {slots.some(Boolean) && (
        <Box
          className="header-row"
          w="100%"
          style={{
            display: 'grid',
            gridTemplateColumns: COLUMNS,
            columnGap: 6,
          }}
        >
          <Box className="header-cell" style={{ ...CELL, opacity: 0.9 }}>
            <Text size="xs">{t('Guess (noun)')}</Text>
          </Box>
          <Box className="header-cell" style={{ ...CELL, opacity: 0.9 }}>
            <Text size="xs">{t('Direction')}</Text>
          </Box>
        </Box>
      )}
      {slots.map((slot, i) => {
        if (over && endRevealDone && !slot) return null;
        if (!slot) {
          return (
            <div
              key={i}
              className="guess-item empty-guess"
              style={{
                width: '100%',
                height: 32,
                background: 'var(--mantine-color-default-hover)',
                borderRadius: 4,
              }}
            />
          );
        }
        const cell = slot.correct ? 'guess-cell correct-cell' : 'guess-cell';
        const style = {
          ...CELL,
          border: '1px solid var(--mantine-color-default-border)',
          fontWeight: 600,
        };
        return (
          <Box
            key={i}
            className={slot.correct ? 'guess-row correct-row' : 'guess-row'}
            w="100%"
            style={{
              display: 'grid',
              gridTemplateColumns: COLUMNS,
              boxSizing: 'border-box',
            }}
          >
            <Box style={style} className={cell}>
              <Text size="sm">{slot.name}</Text>
            </Box>
            <Box style={style} className={cell}>
              {slot.correct ? (
                <Text size="sm">{glyphs.correct}</Text>
              ) : (
                <DirectionArrow direction={slot.direction} />
              )}
            </Box>
          </Box>
        );
      })}
    </Flex>
  );
}
