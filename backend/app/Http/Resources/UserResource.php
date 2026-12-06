<?php

namespace App\Http\Resources;

use App\Enums\PlatformRole;
use App\Support\PortalAccess;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $source = $this->avatarSourcePath();
        $sourceVersion = $source ? hash('sha256', $source) : null;
        $portal = PortalAccess::role($this->resource);
        $profileRoute = match (true) {
            $this->platform_role === PlatformRole::Admin => 'api.v1.admin.profile',
            $portal === 'customer' => 'api.v1.customer.profile',
            default => 'api.v1.pharmacy-operations.profile',
        };

        return [
            'id' => $this->id,
            'name' => $this->name,
            'avatar_url' => $this->avatar_path ? route($profileRoute.'.avatar', [
                'v' => hash('sha256', $this->avatar_path),
            ], absolute: false) : null,
            'avatar_original_url' => $source ? route($profileRoute.'.avatar.original', [
                'v' => $sourceVersion,
            ], absolute: false) : null,
            'avatar_source_version' => $sourceVersion,
            'avatar_crop_settings' => $this->avatar_crop_settings,
            'email' => $this->email,
            'phone' => $this->phone,
            'locale' => $this->locale,
            'platform_role' => $this->platform_role->value,
            'portal' => $portal,
            'created_at' => $this->created_at,
        ];
    }
}
