<?php
/**
 * Offline text provider for WordPress core's AI Client.
 *
 * It answers with $response, or throws $throw, and records each prompt and
 * output schema. Everything between the plugin and this class is core's own
 * code, so a call to a function core doesn't have fails here too.
 *
 * @package LinkExtensionForXFN
 */

use WordPress\AiClient\AiClient;
use WordPress\AiClient\Messages\DTO\MessagePart;
use WordPress\AiClient\Messages\DTO\ModelMessage;
use WordPress\AiClient\Providers\AbstractProvider;
use WordPress\AiClient\Providers\Contracts\ModelMetadataDirectoryInterface;
use WordPress\AiClient\Providers\Contracts\ProviderAvailabilityInterface;
use WordPress\AiClient\Providers\DTO\ProviderMetadata;
use WordPress\AiClient\Providers\Enums\ProviderTypeEnum;
use WordPress\AiClient\Providers\Models\Contracts\ModelInterface;
use WordPress\AiClient\Providers\Models\DTO\ModelConfig;
use WordPress\AiClient\Providers\Models\DTO\ModelMetadata;
use WordPress\AiClient\Providers\Models\DTO\SupportedOption;
use WordPress\AiClient\Providers\Models\Enums\CapabilityEnum;
use WordPress\AiClient\Providers\Models\Enums\OptionEnum;
use WordPress\AiClient\Providers\Models\TextGeneration\Contracts\TextGenerationModelInterface;
use WordPress\AiClient\Providers\ProviderRegistry;
use WordPress\AiClient\Results\DTO\Candidate;
use WordPress\AiClient\Results\DTO\GenerativeAiResult;
use WordPress\AiClient\Results\DTO\TokenUsage;
use WordPress\AiClient\Results\Enums\FinishReasonEnum;

final class XFN_Fake_Text_Provider extends AbstractProvider {

	/** @var string Text the model answers with. Empty means no usable answer. */
	public static string $response = '';

	/** @var string Message of an exception the model throws instead of answering. */
	public static string $throw = '';

	/** @var string[] Text of every prompt that reached the model. */
	public static array $prompts = array();

	/** @var array<int, mixed> Output schema of every prompt that reached the model. */
	public static array $schemas = array();

	/** @var ProviderRegistry|null Core's registry while this one stands in for it. */
	private static ?ProviderRegistry $saved = null;

	private static bool $installed = false;

	/**
	 * Swap core's provider registry for one that holds only this provider, or none.
	 */
	public static function install( bool $registered = true ): void {
		$property = new ReflectionProperty( AiClient::class, 'defaultRegistry' );
		if ( ! self::$installed ) {
			self::$saved     = $property->getValue();
			self::$installed = true;
		}
		$registry = new ProviderRegistry();
		if ( $registered ) {
			$registry->registerProvider( self::class );
		}
		$property->setValue( null, $registry );
		self::reset();
	}

	/** Put core's registry back. Safe to call when nothing was installed. */
	public static function uninstall(): void {
		if ( self::$installed ) {
			$property = new ReflectionProperty( AiClient::class, 'defaultRegistry' );
			$property->setValue( null, self::$saved );
			self::$saved     = null;
			self::$installed = false;
		}
		self::reset();
	}

	public static function reset(): void {
		self::$response = '';
		self::$throw    = '';
		self::$prompts  = array();
		self::$schemas  = array();
	}

	protected static function createProviderMetadata(): ProviderMetadata {
		return new ProviderMetadata( 'xfn-fake-text', 'XFN fake text', ProviderTypeEnum::cloud() );
	}

	protected static function createProviderAvailability(): ProviderAvailabilityInterface {
		return new class() implements ProviderAvailabilityInterface {
			public function isConfigured(): bool {
				return true;
			}
		};
	}

	protected static function createModelMetadataDirectory(): ModelMetadataDirectoryInterface {
		return new class() implements ModelMetadataDirectoryInterface {
			public function listModelMetadata(): array {
				return array( $this->getModelMetadata( 'fixture-text' ) );
			}

			public function hasModelMetadata( string $id ): bool {
				return 'fixture-text' === $id;
			}

			public function getModelMetadata( string $id ): ModelMetadata {
				return new ModelMetadata(
					$id,
					'Fixture text',
					array( CapabilityEnum::textGeneration() ),
					array(
						new SupportedOption( OptionEnum::outputMimeType(), array( 'application/json' ) ),
						new SupportedOption( OptionEnum::outputSchema() ),
						new SupportedOption( OptionEnum::inputModalities() ),
						new SupportedOption( OptionEnum::outputModalities() ),
					)
				);
			}
		};
	}

	protected static function createModel( ModelMetadata $model, ProviderMetadata $provider ): ModelInterface {
		return new class( $model, $provider ) implements ModelInterface, TextGenerationModelInterface {

			private ModelConfig $config;

			public function __construct( private ModelMetadata $model, private ProviderMetadata $provider ) {
				$this->config = new ModelConfig();
			}

			public function metadata(): ModelMetadata {
				return $this->model;
			}

			public function providerMetadata(): ProviderMetadata {
				return $this->provider;
			}

			public function setConfig( ModelConfig $config ): void {
				$this->config = $config;
			}

			public function getConfig(): ModelConfig {
				return $this->config;
			}

			public function generateTextResult( array $prompt ): GenerativeAiResult {
				$text = '';
				foreach ( $prompt as $message ) {
					foreach ( $message->getParts() as $part ) {
						$text .= (string) $part->getText();
					}
				}
				XFN_Fake_Text_Provider::$prompts[] = $text;
				XFN_Fake_Text_Provider::$schemas[] = $this->config->getOutputSchema();
				if ( '' !== XFN_Fake_Text_Provider::$throw ) {
					throw new RuntimeException( XFN_Fake_Text_Provider::$throw );
				}

				return new GenerativeAiResult(
					'xfn-fake-text',
					array( new Candidate( new ModelMessage( array( new MessagePart( XFN_Fake_Text_Provider::$response ) ) ), FinishReasonEnum::stop() ) ),
					new TokenUsage( 0, 0, 0 ),
					$this->provider,
					$this->model
				);
			}

			public function streamGenerateTextResult( array $prompt ): Generator {
				yield $this->generateTextResult( $prompt );
			}
		};
	}
}
