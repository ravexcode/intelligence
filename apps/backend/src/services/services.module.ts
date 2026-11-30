import { Module } from '@nestjs/common';
import { ProfilesModule } from './profiles/profiles.module.js';
import { ProjectsModule } from './projects/projects.module.js';

/**
 * The single `services` section of the API: every connected service
 * (Module + Service + Controller) is registered here and nowhere else.
 * Add a new one with: `pnpm nest g module services/<name>` (+ controller/service).
 */
@Module({
  imports: [ProfilesModule, ProjectsModule],
})
export class ServicesModule {}
