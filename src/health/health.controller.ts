import { Controller, Get, Inject } from "@nestjs/common";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import { DataSource } from "typeorm";
import Redis from "ioredis";
import { REDIS_CLIENT } from "../modules/reservation/constants/redis-tokens.const";

@ApiTags("health")
@Controller()
export class HealthController {
  constructor(
    private readonly dataSource: DataSource,
    @Inject(REDIS_CLIENT) private readonly redis: Redis,
  ) {}

  @Get("health")
  @ApiOperation({
    summary: "Health check",
    description: "Check PostgreSQL and Redis connectivity",
  })
  @ApiResponse({ status: 200, description: "Database and Redis status" })
  async check() {
    const database = await this.checkDatabase();
    const redis = await this.checkRedis();
    const ok = database.status === "up" && redis.status === "up";

    return {
      status: ok ? "ok" : "degraded",
      database,
      redis,
    };
  }

  private async checkDatabase(): Promise<{
    status: "up" | "down";
    message?: string;
  }> {
    try {
      await this.dataSource.query("SELECT 1");
      return { status: "up" };
    } catch (err) {
      return {
        status: "down",
        message: err instanceof Error ? err.message : "Unknown error",
      };
    }
  }

  private async checkRedis(): Promise<{
    status: "up" | "down";
    message?: string;
  }> {
    try {
      await this.redis.ping();
      return { status: "up" };
    } catch (err) {
      return {
        status: "down",
        message: err instanceof Error ? err.message : "Unknown error",
      };
    }
  }
}
