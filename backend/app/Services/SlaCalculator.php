<?php

namespace App\Services;

use App\Models\Holiday;
use Carbon\CarbonImmutable;
use RuntimeException;

class SlaCalculator
{
    public function deadline(CarbonImmutable $startsAt, int $businessMinutes): CarbonImmutable
    {
        return $this->advance($startsAt, $businessMinutes * 60);
    }

    public function workingSeconds(CarbonImmutable $from, CarbonImmutable $until): int
    {
        $day = $from->setTimezone(config('helpdesk.timezone'))->startOfDay();
        $lastDay = $until->setTimezone(config('helpdesk.timezone'));
        $holidays = $this->holidays($day, $lastDay);
        $seconds = 0;

        while ($day->lessThan($until)) {
            if (! $holidays->has($day->toDateString()) && ($shift = $this->shift($day))) {
                [$open, $close] = $shift;
                $start = $from->greaterThan($open) ? $from : $open;
                $end = $until->lessThan($close) ? $until : $close;
                $seconds += max(0, (int) $start->diffInSeconds($end));
            }
            $day = $day->addDay();
        }

        return $seconds;
    }

    public function advance(CarbonImmutable $startsAt, int $seconds): CarbonImmutable
    {
        if ($seconds <= 0) {
            return $startsAt->utc();
        }
        $current = $startsAt->setTimezone(config('helpdesk.timezone'));
        $horizon = max(740, (int) ceil($seconds / 3600) * 4 + 30);
        $holidays = $this->holidays($current, $current->addDays($horizon));

        for ($day = 0; $day < $horizon; $day++, $current = $current->addDay()->startOfDay()) {
            if (! $holidays->has($current->toDateString()) && ($shift = $this->shift($current))) {
                [$open, $close] = $shift;
                $start = $current->greaterThan($open) ? $current : $open;
                $available = max(0, (int) $start->diffInSeconds($close));
                if ($seconds <= $available) {
                    return $start->addSeconds($seconds)->utc();
                }
                $seconds -= $available;
            }
        }

        throw new RuntimeException('SLA deadline could not be calculated within the supported range.');
    }

    private function holidays(CarbonImmutable $from, CarbonImmutable $until): \Illuminate\Support\Collection
    {
        return Holiday::query()->whereDate('date', '>=', $from->toDateString())
            ->whereDate('date', '<=', $until->toDateString())
            ->pluck('date')->map(fn ($date) => $date->toDateString())->flip();
    }

    private function shift(CarbonImmutable $day): ?array
    {
        if (! in_array($day->dayOfWeekIso, config('helpdesk.business_days'), true)) {
            return null;
        }

        return [
            $day->setTimeFromTimeString(config('helpdesk.day_start')),
            $day->setTimeFromTimeString(config('helpdesk.day_end')),
        ];
    }
}
