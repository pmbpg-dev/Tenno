import { Module } from '@nestjs/common';
import { SavedShopsController } from './saved-shops.controller';
import { SavedShopsService } from './saved-shops.service';

@Module({ controllers: [SavedShopsController], providers: [SavedShopsService] })
export class SavedShopsModule {}
