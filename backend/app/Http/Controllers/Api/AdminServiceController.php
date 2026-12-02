<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ServiceCategory;
use App\Models\SlaPolicy;
use App\Services\AdminAudit;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class AdminServiceController extends Controller
{
    public function __construct(private AdminAudit $audit) {}

    public function index(Request $request): array
    {
        abort_unless($request->user()->role === 'admin', 403);

        return [
            'services' => ServiceCategory::query()->with('slaPolicies')->withCount(['tickets', 'divisionUsers'])->orderBy('name')->get(),
        ];
    }

    public function store(Request $request): array
    {
        abort_unless($request->user()->role === 'admin', 403);
        $data = $this->validated($request);
        $slug = Str::slug($data['name']);
        if ($slug === '' || ServiceCategory::query()->where('slug', $slug)->exists()) {
            throw ValidationException::withMessages(['name' => 'Nama layanan sudah digunakan.']);
        }

        return DB::transaction(function () use ($request, $slug, $data): array {
            $result = $this->saveService(new ServiceCategory(), $slug, $data);
            $service = $result['service'];
            $this->audit->record($request->user(), $service, 'created', [], $this->audit->service($service));

            return $result;
        });
    }

    public function update(Request $request, ServiceCategory $serviceCategory): array
    {
        abort_unless($request->user()->role === 'admin', 403);
        $data = $this->validated($request);
        $slug = Str::slug($data['name']);
        if ($slug === '' || ServiceCategory::query()->where('slug', $slug)->whereKeyNot($serviceCategory->id)->exists()) {
            throw ValidationException::withMessages(['name' => 'Nama layanan sudah digunakan.']);
        }

        return DB::transaction(function () use ($request, $serviceCategory, $slug, $data): array {
            $service = ServiceCategory::query()->lockForUpdate()->findOrFail($serviceCategory->id);
            $before = $this->audit->service($service);
            $result = $this->saveService($service, $slug, $data);
            $this->audit->record($request->user(), $service, 'updated', $before, $this->audit->service($service));

            return $result;
        });
    }

    public function toggle(Request $request, ServiceCategory $serviceCategory): array
    {
        abort_unless($request->user()->role === 'admin', 403);
        $data = $request->validate(['is_active' => ['required', 'boolean']]);
        DB::transaction(function () use ($request, $serviceCategory, $data): void {
            $service = ServiceCategory::query()->lockForUpdate()->findOrFail($serviceCategory->id);
            $before = $this->audit->service($service);
            $service->update(['is_active' => $data['is_active']]);
            $this->audit->record($request->user(), $service, 'updated', $before, $this->audit->service($service));
        });

        return ['id' => $serviceCategory->id, 'is_active' => $data['is_active']];
    }

    public function destroy(Request $request, ServiceCategory $serviceCategory): Response
    {
        abort_unless($request->user()->role === 'admin', 403);
        DB::transaction(function () use ($request, $serviceCategory): void {
            $service = ServiceCategory::query()->lockForUpdate()->findOrFail($serviceCategory->id);
            if ($service->is_active || $service->tickets()->exists() || $service->divisionUsers()->exists()) {
                throw ValidationException::withMessages(['service' => 'Hanya layanan nonaktif tanpa tiket atau petugas yang dapat dihapus.']);
            }
            $this->audit->record($request->user(), $service, 'deleted', $this->audit->service($service), []);
            $service->delete();
        });

        return response()->noContent();
    }

    private function validated(Request $request): array
    {
        return $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:80'],
            'description' => ['required', 'string', 'min:5', 'max:500'],
            'is_active' => ['required', 'boolean'],
            'sla' => ['required', 'array:low,normal,high'],
            'sla.*' => ['required', 'array:first_response_minutes,resolution_minutes'],
            'sla.low.first_response_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'sla.low.resolution_minutes' => ['required', 'integer', 'min:1', 'max:20160', 'gte:sla.low.first_response_minutes'],
            'sla.normal.first_response_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'sla.normal.resolution_minutes' => ['required', 'integer', 'min:1', 'max:20160', 'gte:sla.normal.first_response_minutes'],
            'sla.high.first_response_minutes' => ['required', 'integer', 'min:1', 'max:10080'],
            'sla.high.resolution_minutes' => ['required', 'integer', 'min:1', 'max:20160', 'gte:sla.high.first_response_minutes'],
        ], [
            'sla.*.resolution_minutes.gte' => 'Target penyelesaian harus sama dengan atau lebih lama dari target respons.',
        ]);
    }

    private function saveService(ServiceCategory $service, string $slug, array $data): array
    {
        if ($service->exists && $service->tickets()->exists()) {
            $slug = $service->slug;
        }
        $service->fill([
            'name' => trim($data['name']),
            'slug' => $slug,
            'description' => trim($data['description']),
            'first_response_minutes' => $data['sla']['normal']['first_response_minutes'],
            'resolution_minutes' => $data['sla']['normal']['resolution_minutes'],
            'is_active' => $service->exists ? $service->is_active : $data['is_active'],
        ])->save();

        foreach ($data['sla'] as $priority => $target) {
            SlaPolicy::query()->updateOrCreate(
                ['service_category_id' => $service->id, 'priority' => $priority],
                $target,
            );
        }

        return ['service' => $service->load('slaPolicies')->loadCount('tickets')];
    }
}
