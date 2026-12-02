<?php

namespace Database\Seeders;

use App\Models\ServiceCategory;
use Illuminate\Database\Seeder;

class ServiceCategorySeeder extends Seeder
{
    public function run(): void
    {
        $services = [
            ['name' => 'IT Support', 'slug' => 'it-support', 'description' => 'Akun, perangkat, jaringan, dan aplikasi kerja.', 'normal_response' => 120, 'normal_resolution' => 480],
            ['name' => 'Fasilitas', 'slug' => 'fasilitas', 'description' => 'Ruang kerja, akses gedung, dan peralatan kantor.', 'normal_response' => 240, 'normal_resolution' => 960],
            ['name' => 'Administrasi', 'slug' => 'administrasi', 'description' => 'Surat keterangan dan layanan administrasi karyawan.', 'normal_response' => 480, 'normal_resolution' => 1440],
        ];
        $multipliers = [
            'high' => ['response' => 0.25, 'resolution' => 0.5],
            'normal' => ['response' => 1, 'resolution' => 1],
            'low' => ['response' => 2, 'resolution' => 2],
        ];

        foreach ($services as $service) {
            $category = ServiceCategory::query()->updateOrCreate(
                ['slug' => $service['slug']],
                [
                    'name' => $service['name'],
                    'description' => $service['description'],
                    'first_response_minutes' => $service['normal_response'],
                    'resolution_minutes' => $service['normal_resolution'],
                    'is_active' => true,
                ],
            );

            foreach ($multipliers as $priority => $multiplier) {
                $category->slaPolicies()->updateOrCreate(
                    ['priority' => $priority],
                    [
                        'first_response_minutes' => max(15, (int) ($service['normal_response'] * $multiplier['response'])),
                        'resolution_minutes' => max(30, (int) ($service['normal_resolution'] * $multiplier['resolution'])),
                    ],
                );
            }
        }
    }
}
